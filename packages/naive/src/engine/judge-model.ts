// Naive's judge as a DecisionModel (EE-252 on effect/ai, Effect 4.1.5). A judge site declares what it wants to know as
// a Decision definition and asks for it with `yield* DecisionModel.decide(definition, { input })`; the provider under
// that call is Naive's own judge seam (judge() in packages/naive/src/engine/caching.ts), so Jev stays the one provider
// and the detector lines, the consent rule, the judgment cache and the answer log stay Naive's.
//
//   JudgeDecisionModel   the layer: DecisionModel over judge(), built the way Effect's own Typesafe provider is
//                        (repos/effect/packages/ai/typesafe/src/TypeSafeDecisionModel.ts), with Jev's two-decimal
//                        probabilities, images and locate decisions
//   JudgeCall            which venture, site and consent the decision is asked under: a Context.Reference, so the
//                        layer needs no venture and a site sets it per call
//   withJudge            both at once, around a site's own Effect
//   withheldOf           Naive's refusal read back out of a failed decision, so a site keeps its offline rule
//
// The layer is not in VentureLayer (packages/naive/src/core/effect/runtime.ts). That module is layer A and the judge
// seam it would have to import is in the engine, so a site provides this layer itself, which withJudge does.
//
// The provider yields judgeEffect, the seam itself, so a decision keeps the caller's services, span and interruption.

import { createHash } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import { AiError, DecisionModel } from "effect/ai";
import { providerAnswerOf, questionOf } from "../core/judge-decision.ts";
import type { ImageAsset, JudgeQuestion } from "../core/judge-protocol.ts";
import { type JudgeError, judgeEffect, JudgeWithheld, type JudgeOptions } from "./caching.ts";

/** The services the judge seam runs on, which the layer takes from where it is built: files and the host's judge. */
export type JudgeServices = "naive/VentureFs" | "naive/Judge";

/** The module name every failure of this provider carries, so withheldOf reads only Naive's own refusals. */
export const MODULE = "naive/Judge";

/** Which venture a decision is asked for, which site is asking, and the options judge() takes. */
export type JudgeCallShape = {
  /** The venture, whose cache, consent and answer log the judgment goes through; null keeps nothing. */
  readonly dir: string | null;
  /** The judge site asking, written on each answer log line. */
  readonly site: string;
} & Pick<JudgeOptions, "cmd" | "life" | "actor" | "actor_id" | "private" | "packages" | "send" | "allowStale">;

/**
 * Which venture, site and consent the next decision is asked under. A reference, not a service, so the layer is built
 * without a venture and every site sets its own: `Effect.provideService(effect, JudgeCall, { dir, site })`, or withJudge.
 */
export const JudgeCall: Context.Reference<JudgeCallShape> = Context.Reference<JudgeCallShape>("naive/JudgeCall", {
  defaultValue: () => ({ dir: null, site: "system/judge" }),
});

const fail = (reason: AiError.AiErrorReason): AiError.AiError => AiError.make({ module: MODULE, method: "decide", reason });

/**
 * Naive's refusals and failures as the AiError a provider is contracted to fail with. The two refusals keep their own
 * reason, so withheldOf tells them apart: nothing to send to (no judge here) is a missing key, and nobody having
 * allowed the state to leave the machine is a content policy, which is what it is, enforced on Naive's side.
 */
const failureOf = (e: JudgeError): AiError.AiError => {
  if (e instanceof JudgeWithheld) {
    return e.reason === "not-consented"
      ? fail(new AiError.ContentPolicyError({ description: e.message }))
      : fail(new AiError.AuthenticationError({ kind: "MissingKey", description: e.message }));
  }
  return fail(new AiError.UnknownError({ description: e.message }));
};

/**
 * Naive's own refusal read back out of a failed decision: no judge answers here, or no person let the state leave the
 * machine. Null when a judge answered and something else went wrong, so a site falls back on its offline rule for the
 * first and reports the second.
 */
export const withheldOf = (e: AiError.AiError): JudgeWithheld | null => {
  if (e.module !== MODULE) return null;
  const why = "description" in e.reason && typeof e.reason.description === "string" ? e.reason.description : e.reason.message;
  if (e.reason._tag === "ContentPolicyError") return new JudgeWithheld("not-consented", why);
  if (e.reason._tag === "AuthenticationError" && e.reason.kind === "MissingKey") return new JudgeWithheld("no-judge", why);
  return null;
};

/** An image of a decision's input as the asset Naive's protocol carries: base64 PNG or JPEG, no data: prefix. */
const assetOf = (image: DecisionModel.ProviderImage["image"]): ImageAsset | string => {
  let { data, mediaType } = image;
  if (data instanceof URL) {
    const m = /^data:([^,;]*)[^,]*;base64,(.*)$/si.exec(data.href.split("#", 1)[0]);
    if (!m) return "the judge takes base64 image data or a base64 data URL; it does not fetch a URL";
    mediaType = m[1] || mediaType;
    try { data = decodeURIComponent(m[2]); } catch { return "an image data URL must hold valid percent-encoding"; }
  }
  switch (mediaType.toLowerCase()) {
    case "image/png": return { type: "image", format: "png", data_base64: data };
    case "image/jpeg": case "image/jpg": return { type: "image", format: "jpg", data_base64: data };
    default: return `the judge takes PNG or JPEG images, not ${mediaType}`;
  }
};

/**
 * What an image is named in the state: its format and its bytes. DecisionModel names each image with a reference it
 * draws at random on every call, which would key the judgment cache differently each time, so the state the judge sees
 * names each image by what it is and the same judgment is asked once.
 */
const assetKey = (a: ImageAsset): string => createHash("sha256").update(`${a.format}\n${a.data_base64}`).digest("hex").slice(0, 24);

/** The state with each image's reference replaced by the key its asset is held under. */
const named = (state: unknown, keys: Record<string, string>): unknown => {
  if (typeof state === "string") return keys[state] ?? state;
  if (Array.isArray(state)) return state.map((v) => named(v, keys));
  if (state && typeof state === "object") return Object.fromEntries(Object.entries(state).map(([k, v]) => [k, named(v, keys)]));
  return state;
};

/** Naive's judge as a DecisionModel. Jev rounds each probability to two decimals, which is what a distribution is read against. */
export const judgeDecisionModel: Effect.Effect<DecisionModel.DecisionModel, never, JudgeServices> = Effect.flatMap(Effect.context<JudgeServices>(), (services) => DecisionModel.make({
  probabilityPrecision: 2,
  supportsImages: true,
  supportsLocate: true,
  decide: Effect.fnUntraced(function* ({ state, decisions, images }) {
    const call = yield* JudgeCall;
    const questions: Record<string, JudgeQuestion> = {};
    for (const [key, d] of Object.entries(decisions)) questions[key] = questionOf(d);
    const assets: Record<string, ImageAsset> = {}, keys: Record<string, string> = {};
    for (const { reference, image } of images ?? []) {
      const a = assetOf(image);
      if (typeof a === "string") return yield* Effect.fail(fail(new AiError.InvalidUserInputError({ description: a })));
      keys[reference] = assetKey(a);
      assets[keys[reference]] = a;
    }
    const { dir, site, ...options } = call;
    const asked = images?.length ? { state: named(state, keys), questions, assets } : { state, questions };
    const judged = yield* judgeEffect(dir, asked, { site, ...options }).pipe(Effect.mapError(failureOf), Effect.provideContext(services));
    const answers: Record<string, DecisionModel.ProviderAnswer> = {};
    for (const [key, d] of Object.entries(decisions)) {
      const a = providerAnswerOf(d, judged.answers[key]);
      if (a) answers[key] = a;
    }
    return {
      answers,
      usage: { inputTokens: judged.input_tokens ?? undefined, outputTokens: undefined },
      ...(judged.model ? { modelId: judged.model } : undefined),
    };
  }),
}));

/** The layer a judge site provides to ask its decisions through Naive's judge. */
export const JudgeDecisionModel: Layer.Layer<DecisionModel.DecisionModel, never, JudgeServices> = Layer.effect(DecisionModel.DecisionModel, judgeDecisionModel);

/** A site's Effect with Naive's judge under it, asked for one venture and site. */
export const withJudge = (call: JudgeCallShape) =>
  <A, E, R>(effect: Effect.Effect<A, E, R | DecisionModel.DecisionModel>): Effect.Effect<A, E, Exclude<R, DecisionModel.DecisionModel> | JudgeServices> =>
    Effect.provideService(Effect.provide(effect, JudgeDecisionModel), JudgeCall, call);

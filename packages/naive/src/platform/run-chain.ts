// The run log's hash chain, re-exported from core so the timeline port and the provenance log share one
// chain function. The rules are in packages/naive/src/core/run-chain.ts.

export { chainLine, chainText, chainTip, checkRunChain, type ChainBreak, type ChainVerdict, type RunLine } from "../core/run-chain.ts";

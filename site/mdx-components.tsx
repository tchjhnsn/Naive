import { useMDXComponents as getDocsComponents } from "nextra-theme-docs";
import { CTA, Closing, Fact, FactList, Feature, Features, Lifecycle, Section, Statement } from "@/components/marketing";
import { Page } from "@/components/containers";
import { WaitlistForm } from "@/components/waitlist-form";

export function useMDXComponents(components?: Record<string, unknown>) {
  return {
    ...getDocsComponents(),
    Page,
    Statement,
    Section,
    Features,
    Feature,
    Closing,
    CTA,
    Fact,
    FactList,
    Lifecycle,
    WaitlistForm,
    ...components,
  };
}

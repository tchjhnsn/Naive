import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn/ui's Button, on the site's design tokens. A link that should look like a button takes buttonVariants() as its
// className, as shadcn/ui does, so the element stays an <a>.
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-3 whitespace-nowrap rounded-full font-semibold transition-[transform,opacity] duration-150 hover:-translate-y-px hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current motion-reduce:transition-none motion-reduce:hover:translate-y-0 no-underline hover:no-underline",
  {
    variants: {
      variant: {
        default: "bg-move text-move-on",
        inverse: "bg-band-on text-band",
        outline: "border border-rule text-fg",
      },
      size: {
        default: "h-10 px-5 text-sm",
        lg: "h-14 px-7 text-base md:h-16 md:px-9 md:text-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

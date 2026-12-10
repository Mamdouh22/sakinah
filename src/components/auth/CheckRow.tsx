"use client";

import type { ComponentProps, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/Checkbox";
import { Link } from "@/i18n/navigation";

type Props = Omit<ComponentProps<typeof Checkbox>, "label"> & {
  /**
   * A key in the `auth` namespace whose text holds tags, for example
   * "I accept the <terms>terms</terms> and the <privacy>privacy policy</privacy>".
   * One phrase, so the word order can differ between languages (G34).
   */
  phrase: string;
  /** Tag name to page path, for example { terms: "/terms", privacy: "/privacy" }. */
  links?: Record<string, string>;
};

/** A Checkbox row, 44px high, whose label can hold inline links that keep a 44px target and open in the same tab. */
export function CheckRow({ phrase, links = {}, ...rest }: Props) {
  const t = useTranslations("auth");
  const tags: Record<string, (chunks: ReactNode) => ReactNode> = {};
  for (const [tag, href] of Object.entries(links)) {
    tags[tag] = (chunks) => (
      <Link href={href} className="focus-ring inline-flex min-h-touch items-center rounded-pill px-1 text-primary underline">
        {chunks}
      </Link>
    );
  }
  return <Checkbox label={t.rich(phrase, tags)} {...rest} />;
}

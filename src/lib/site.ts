// Public site config. Repo/docs URLs are injected at build via NEXT_PUBLIC_*
// (set on the host after the repo is published). No secrets here.
export const SITE = {
  repo: process.env.NEXT_PUBLIC_REPO_URL || "",
  name: "Stain",
  tagline: "You can launder the money. You can't wash the ledger.",
};

import type { Tag, TagGroup } from "./types";

/** Tag groups including adjacent markets (signals.tag_group 'adjacent'). */
export type SignalTagGroup = TagGroup | "adjacent";

/** A tag as /v1/tags returns it, with its own audience and context words. */
export type SignalTagRow = Omit<Tag, "group"> & {
  group: SignalTagGroup;
  audience: string[];
  context: string[];
};

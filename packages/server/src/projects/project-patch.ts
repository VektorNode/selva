import { slugify, type ProjectPatch } from '@selvajs/platform';

export type ProjectSettingsInput = Omit<ProjectPatch, 'slug'>;

/**
 * The store patch for a settings change. A renamed project gets a slug from its new name, so the
 * two don't drift apart; a name with no usable letters keeps the current slug.
 */
export function projectPatch({
	name,
	description,
	visibility,
	autoJoinOnUpload
}: ProjectSettingsInput): ProjectPatch {
	const slug = name === undefined ? undefined : slugify(name) || undefined;
	return { name, slug, description, visibility, autoJoinOnUpload };
}

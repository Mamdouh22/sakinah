import type { ProfileEditor } from "@/lib/professional/repo";
export function profileInput(profile: ProfileEditor) {
  const { editorVersion: _version, ...input } = profile;
  void _version;
  return input;
}

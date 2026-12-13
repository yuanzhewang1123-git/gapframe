import metadata from '../package.json' with { type: 'json' };

// The editor release describes the writer. The file format is a separate,
// backwards-compatible interface, including for projects without this field.
export const editorVersion = 'v' + metadata.version;
export function projectFile(list, options) {
  return JSON.stringify({ format: 'gapframe-director-1', editorVersion, list, options }, null, 2);
}

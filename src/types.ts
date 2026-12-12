export type NoteData = { text: string; sha: string };
export type OpenNote = NoteData & { path: string; ticket: number };
export type Write =
  | { path: string; text: string; sha?: string; image?: never }
  | { path: string; image: string; sha?: never; text?: never };
export type StorageAPI = {
  thumbnail?: string;
  tree: () => Promise<string[]>;
  get: (path: string) => Promise<NoteData>;
  img: (path: string) => string | undefined;
  search: (q: string) => Promise<string[]>;
  put: (data: Write) => Promise<{ sha: string }>;
};
export type Navigate = (
  path: string,
  refresh?: boolean,
  create?: boolean,
) => Promise<void>;
export type Upload = (
  file: File,
  insert: (text: string) => void,
) => Promise<void>;
export type EditorProps = {
  paths: string[];
  path: string;
  side: boolean;
  toggleSide: () => void;
  text: string;
  edit: (text: string) => void;
  upload: Upload;
  dirty: boolean;
  busy: boolean;
  save: () => Promise<void>;
  done: () => void;
};

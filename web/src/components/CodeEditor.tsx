import { useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import { useTheme } from "../theme";
import { THEMES, type ThemeDef } from "../themes";
import { FONT_STACKS, useSettings } from "../settings";

const MONACO_LANG: Record<string, string> = {
  java: "java",
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  cpp: "cpp",
};

/** Monaco only accepts 6-digit hex (3-digit shorthand throws "Illegal value
 *  for token color"). Expand shorthand so no theme can crash the editor. */
function normalizeHex(hex: string): string {
  return /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.test(hex)
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex;
}

/** Blend two hex colors (t = share of b) → 6-digit hex without the '#'. */
function mix(a: string, b: string, t: number): string {
  const pa = normalizeHex(a).replace("#", "");
  const pb = normalizeHex(b).replace("#", "");
  const ch = (i: number) => {
    const x = parseInt(pa.slice(i, i + 2), 16);
    const y = parseInt(pb.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  };
  return ch(0) + ch(2) + ch(4);
}

function hexToRgba(hex: string, a: number): string {
  const n = normalizeHex(hex).replace("#", "");
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** Monaco only accepts theme names matching [a-zA-Z0-9-]. Ported monkeytype
 *  ids contain underscores (rose_pine, miami_nights, ...) which make
 *  defineTheme throw "Illegal theme name!" and kill the editor. Sanitized
 *  names must stay unique: modern-dolch-light and modern_dolch_light both
 *  collapse to the same name, so later duplicates get a -2 suffix. */
const monacoNameById = new Map<string, string>();
{
  const seen = new Map<string, number>();
  for (const t of THEMES) {
    const base = `trucoder-${t.id.replace(/[^a-zA-Z0-9-]/g, "-")}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    monacoNameById.set(t.id, n === 0 ? base : `${base}-${n + 1}`);
  }
}
const monacoThemeName = (id: string) => monacoNameById.get(id) ?? `trucoder-${id}`;

/** Build a Monaco editor theme that mirrors a TruCoder theme: the chrome
 *  (background, foreground, caret, selection, line numbers, gutter, widgets)
 *  is tinted from the theme palette while token colors are inherited from the
 *  matching light/dark base so syntax highlighting stays crisp. */
function defineEditorTheme(monaco: any, t: ThemeDef) {
  const c = { ...t.colors };
  for (const key of Object.keys(c) as (keyof typeof c)[]) {
    c[key] = normalizeHex(c[key]);
  }
  try {
    monaco.editor.defineTheme(monacoThemeName(t.id), {
      base: t.kind === "dark" ? "vs-dark" : "vs",
      inherit: true,
      // Token colors come from the theme palette (like monkeytype's caret and
      // accent do), so code reads as part of the theme instead of the stock
      // blue/green of vs/vs-dark. Four hues: accent, ok, err, and an ink/accent
      // blend; comments and punctuation recede into muted.
      rules: [
        { token: "comment", foreground: mix(c.muted, c.bg, 0.1), fontStyle: "italic" },
        { token: "keyword", foreground: mix(c.accent, c.ink, 0.1) },
        { token: "keyword.control", foreground: mix(c.accent, c.ink, 0.1) },
        { token: "storage", foreground: mix(c.accent, c.ink, 0.1) },
        { token: "string", foreground: mix(c.ok, c.ink, 0.1) },
        { token: "string.escape", foreground: mix(c.ok, c.ink, 0.45) },
        { token: "number", foreground: mix(c.err, c.ink, 0.1) },
        { token: "type", foreground: mix(c.accent, c.ink, 0.55) },
        { token: "type.identifier", foreground: mix(c.accent, c.ink, 0.55) },
        { token: "annotation", foreground: mix(c.err, c.accent, 0.5) },
        { token: "keyword.int", foreground: mix(c.accent, c.ink, 0.55) },
        { token: "keyword.type", foreground: mix(c.accent, c.ink, 0.55) },
        { token: "delimiter.square", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "delimiter.curly", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "delimiter.parenthesis", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "delimiter.bracket", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "delimiter.angle", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "delimiter", foreground: mix(c.muted, c.ink, 0.35) },
        { token: "operator", foreground: mix(c.accent, c.ink, 0.5) },
        { token: "identifier", foreground: c.ink.replace("#", "") },
      ],
      colors: {
        "editor.background": "#" + mix(c.bg, c.ink, 0.05),
        "editor.foreground": c.ink,
        "editorCursor.foreground": c.caret,
        "editor.selectionBackground": hexToRgba(c.accent, 0.28),
        "editor.inactiveSelectionBackground": hexToRgba(c.accent, 0.1),
        "editor.lineHighlightBackground": "#" + mix(c.bg, c.ink, 0.09),
        "editorLineNumber.foreground": c.muted,
        "editorLineNumber.activeForeground": c.ink,
        "editorGutter.background": "#" + mix(c.bg, c.ink, 0.05),
        "editorWidget.background": c.surface,
        "editorWidget.border": c.hairline,
        "editorIndentGuide.background1": c.hairline,
        "editorIndentGuide.activeBackground1": hexToRgba(c.muted, 0.5),
        "editorBracketHighlight.foreground1": "#" + mix(c.accent, c.ink, 0.2),
        "editorBracketHighlight.foreground2": "#" + mix(c.ok, c.ink, 0.2),
        "editorBracketHighlight.foreground3": "#" + mix(c.err, c.ink, 0.2),
        "editorBracketHighlight.foreground4": "#" + mix(c.accent, c.ink, 0.2),
        "editorBracketHighlight.foreground5": "#" + mix(c.ok, c.ink, 0.2),
        "editorBracketHighlight.foreground6": "#" + mix(c.err, c.ink, 0.2),
        "scrollbarSlider.background": hexToRgba(c.muted, 0.3),
        "scrollbarSlider.hoverBackground": hexToRgba(c.muted, 0.45),
      },
    });
  } catch {
    // ponytail: a broken theme is skipped rather than killing the editor;
    // the app keeps running and the user can switch away. Remove the
    // try/catch if themes ever get validated at build time.
  }
}

/** Turn off Monaco's JS/TS diagnostics. The sandbox (not Monaco) is the judge,
 *  and the harness stubs are fragments (and start with unused parameters), so
 *  its type-checking only produces spurious squiggles on valid code. */
function disableDiagnostics(monaco: any) {
  try {
    ["javascript", "typescript"].forEach((kind) => {
      const defaults = monaco.languages.typescript[`${kind}Defaults`];
      defaults.setDiagnosticsOptions({
        noSemanticValidation: true,
        noSyntaxValidation: true,
      });
      defaults.setCompilerOptions({
        noUnusedLocals: false,
        noUnusedParameters: false,
      });
    });
  } catch {
    /* non-fatal */
  }
}

/** Clear every marker currently on the model (by owner), so no squiggles show. */
function clearMarkers(monaco: any, model: any) {
  try {
    const marks: any[] = monaco.editor.getModelMarkers({ resource: model.uri });
    const owners = [...new Set(marks.map((m: any) => m.owner))];
    owners.forEach((o) => monaco.editor.setModelMarkers(model, o, []));
  } catch {
    /* non-fatal */
  }
}

export default function CodeEditor({
  language,
  value,
  onChange,
}: {
  language: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { theme } = useTheme();
  const { settings } = useSettings();
  const editorRef = useRef<any>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const vimRef = useRef<any>(null);
  const [editorReady, setEditorReady] = useState(false);

  // When the language switches, Monaco's worker re-evaluates the model and can
  // add diagnostics asynchronously — disable them and clear any that appear.
  useEffect(() => {
    const monaco = (window as any).__tcMonaco;
    const ed = (window as any).__tcEditor;
    if (!monaco || !ed) return;
    disableDiagnostics(monaco);
    const model = ed.getModel();
    if (!model) return;
    clearMarkers(monaco, model);
    const t = setTimeout(() => clearMarkers(monaco, model), 500);
    return () => clearTimeout(t);
  }, [language]);

  // Vim key bindings (monaco-vim). Loaded lazily — the chunk only downloads
  // when vim mode is enabled. Runs when the setting changes or the editor
  // finishes mounting (the editor arrives asynchronously after first render).
  useEffect(() => {
    if (!editorReady) return;
    const ed = editorRef.current;
    if (!ed) return;
    if (settings.keyBinding === "vim") {
      let cancelled = false;
      import("../vendor/monaco-vim.cjs")
        .then(({ initVimMode }) => {
          if (cancelled || !editorRef.current) return;
          vimRef.current?.dispose?.();
          vimRef.current = initVimMode(editorRef.current, statusRef.current);
        })
        .catch((err) => {
          console.warn("vim mode failed to load:", err);
        });
      return () => {
        cancelled = true;
        vimRef.current?.dispose?.();
        vimRef.current = null;
      };
    }
    vimRef.current?.dispose?.();
    vimRef.current = null;
  }, [settings.keyBinding, editorReady]);

  // Web fonts load asynchronously, but Monaco measures glyph widths when the
  // editor mounts and keeps those metrics forever. If the selected font was
  // still downloading (first visit, or a font nothing else in the DOM uses),
  // Monaco renders with the fallback face from the stack — which is why font
  // changes appeared to do nothing. Force the @font-face download and tell
  // Monaco to re-measure once the real face is available.
  useEffect(() => {
    if (!editorReady) return;
    const ed = editorRef.current;
    const monaco = (window as any).__tcMonaco;
    if (!ed || !monaco) return;
    let cancelled = false;
    // First face of the stack (e.g. "Fira Code" from "'Fira Code', ui-monospace…")
    const family = FONT_STACKS[settings.font]
      .split(",")[0]
      .replace(/['"]/g, "")
      .trim();
    const probe = (done: () => void) => {
      try {
        // Monaco's own measurement happens on a canvas and never triggers a
        // CSS font load; fonts.load() kicks the download off explicitly.
        document.fonts
          .load(
            `16px "${family}"`,
            "0123456789abcdefghijklmnopqrstuvwxyz{}[]()=<>+-*/&|!"
          )
          .then(done, done);
      } catch {
        done();
      }
    };
    probe(() => {
      if (cancelled) return;
      try {
        monaco.editor.remeasureFonts();
        ed.layout();
      } catch {
        /* non-fatal */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [settings.font, settings.ligatures, editorReady]);

  // Browser zoom / devicePixelRatio changes make Monaco's cached glyph metrics
  // stale (gutter numbers drift out of their column). Zoom fires `resize`, so
  // re-measure shortly after the last one.
  useEffect(() => {
    if (!editorReady) return;
    let t = 0;
    const on = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        try {
          (window as any).__tcMonaco?.editor.remeasureFonts();
          editorRef.current?.layout();
        } catch {
          /* non-fatal */
        }
      }, 150);
    };
    window.addEventListener("resize", on);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", on);
    };
  }, [editorReady]);

  function beforeMount(monaco: any) {
    (window as any).__tcMonaco = monaco;
    THEMES.forEach((t) => defineEditorTheme(monaco, t));
    disableDiagnostics(monaco);
  }

  function handleMount(editor: any, monaco: any) {
    editorRef.current = editor;
    (window as any).__tcEditor = editor;
    disableDiagnostics(monaco);
    const model = editor.getModel?.();
    if (model) {
      clearMarkers(monaco, model);
      setTimeout(() => clearMarkers(monaco, model), 500);
    }
    setEditorReady(true);
  }

  return (
    <div className="editor-surface">
      <Editor
        height="100%"
        language={MONACO_LANG[language] ?? "javascript"}
        value={value}
        onChange={(v) => onChange(v ?? "")}
        theme={monacoThemeName(theme.id)}
        beforeMount={beforeMount}
        onMount={handleMount}
        options={{
          fontFamily: FONT_STACKS[settings.font],
          fontSize: settings.fontSize,
          fontLigatures: settings.ligatures,
          tabSize: settings.tabSize,
          insertSpaces: true,
          wordWrap: settings.wordWrap ? "on" : "off",
          lineNumbers: settings.relativeLineNumbers ? "relative" : "on",
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 14, bottom: 14 },
          cursorBlinking: "smooth",
        }}
      />
      <div ref={statusRef} className="vim-statusbar" />
    </div>
  );
}

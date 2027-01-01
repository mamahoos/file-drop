import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  addMimeRule,
  MIME_PRESETS,
  parseMimeList,
  serializeMime,
  toggleMimeRule,
} from "@/lib/mime";

type MimePickerProps = {
  name: string;
  value: string;
  onChange: (next: string) => void;
  hint?: string;
};

function tileLabel(rule: string): { type: string; sub: string } {
  const slash = rule.indexOf("/");
  return { type: rule.slice(0, slash), sub: rule.slice(slash + 1) };
}

export function MimePicker({ name, value, onChange, hint }: MimePickerProps) {
  const selected = parseMimeList(value);
  const extras = selected.filter(
    (rule) => !(MIME_PRESETS as readonly string[]).includes(rule),
  );
  const tiles = [...MIME_PRESETS, ...extras];
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  function toggle(rule: string) {
    onChange(serializeMime(toggleMimeRule(selected, rule)));
  }

  function addCustom() {
    const result = addMimeRule(selected, draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError("");
    setDraft("");
    onChange(serializeMime(result.value));
  }

  return (
    <fieldset className="mime-picker">
      <legend>Allowed types</legend>
      <p className="lede">
        {hint ??
          "Tap tiles. Custom types must be type/subtype. Uploads still sniff magic bytes."}
      </p>
      <input type="hidden" name={name} value={value} />
      <div className="mime-grid" role="group" aria-label="MIME allowlist">
        {tiles.map((rule) => {
          const { type, sub } = tileLabel(rule);
          const pressed = selected.includes(rule);
          return (
            <button
              key={rule}
              type="button"
              className="mime-tile"
              aria-pressed={pressed}
              onClick={() => toggle(rule)}
            >
              <span className="mime-tile-type">{type}</span>
              <span className="mime-tile-sub">{sub}</span>
            </button>
          );
        })}
      </div>
      <div className="mime-custom">
        <label className="field">
          <span>Custom type</span>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
            placeholder="audio/ogg"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
          />
        </label>
        <Button type="button" variant="outline" className="min-h-11" onClick={addCustom}>
          Add
        </Button>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

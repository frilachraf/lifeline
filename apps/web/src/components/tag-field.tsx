"use client";

import { cleanTags, MAX_TAG_LENGTH } from "@lifeline/shared";
import { Icon } from "@lifeline/ui";
import { useId, useState } from "react";

/** Tags as removable chips. Enter, a comma or leaving the box adds what was typed. */
export function TagField({
  tags,
  suggestions,
  onChange,
}: {
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
}) {
  const id = useId();
  const [text, setText] = useState("");

  function add(value: string) {
    onChange(cleanTags([...tags, ...value.split(",")]));
    setText("");
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        Tags (optional)
      </label>
      {tags.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="flex max-w-full items-center rounded-control border border-rule bg-wash pl-3 text-sm"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((other) => other !== tag))}
                className="grid size-9 cursor-pointer place-items-center"
              >
                <Icon name="close" size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={text}
        list={`${id}-known`}
        maxLength={MAX_TAG_LENGTH}
        placeholder="Type a tag, then press Enter"
        onChange={({ target }) =>
          target.value.includes(",") ? add(target.value) : setText(target.value)
        }
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !text.trim()) return;
          event.preventDefault();
          add(text);
        }}
        onBlur={() => text.trim() && add(text)}
        className="h-[47px] w-full rounded-control border border-rule bg-sheet px-[15px] text-[15px] placeholder:text-ink-soft"
      />
      <datalist id={`${id}-known`}>
        {suggestions
          .filter((name) => !tags.includes(name))
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>
    </div>
  );
}

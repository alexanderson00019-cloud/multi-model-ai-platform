"use client";

import { useState } from "react";
import { Input } from "./fields";

interface NumberInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: number | null;
  /** Null when the field is empty. */
  onChange: (value: number | null) => void;
}

/** Keeps what was typed, so "0." and an empty field survive while editing. */
export function NumberInput({ value, onChange, ...props }: NumberInputProps) {
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <Input
      {...props}
      type="number"
      inputMode={props.step && props.step !== 1 ? "decimal" : "numeric"}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(event.target.value === "" ? null : event.target.valueAsNumber);
      }}
    />
  );
}

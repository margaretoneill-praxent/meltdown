import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ChangeEvent, RefObject } from "react";

export interface MaskedFormatResult {
  text: string;
  caret: number;
}

export interface UseMaskedInputOptions<V> {
  /** External value. `undefined` means the consumer does not control the field. */
  value: V | null | undefined;
  /** Identity of `value` for change detection; defaults to `value` itself. */
  syncKey?: unknown;
  /** Formats raw typed text and maps the caret. */
  format(raw: string, caret: number): MaskedFormatResult;
  /** Display text for an external value. */
  toText(value: V | null | undefined): string;
  /** True when `text` already represents `value`, so it must not be overwritten. */
  matches(text: string, value: V | null): boolean;
  /** Called with the formatted text after every change. */
  onTextChange?(text: string): void;
  /** Blur hook point: returns the normalized text. */
  normalize?(text: string): string;
}

export interface MaskedInputProps {
  ref: RefObject<HTMLInputElement | null>;
  value: string;
  onChange(event: ChangeEvent<HTMLInputElement>): void;
  onFocus(): void;
  onBlur(): void;
}

/**
 * Shared engine for the masked text fields (Req 5.1, 6.1, 7.1, 7.2).
 *
 * - Change: raw text goes through `format`; the caret is restored after render.
 *   A forced re-render covers ignored keys, where the text does not change.
 * - Backspace or Delete on a separator: the browser removes only the separator,
 *   so formatting returns the old text. The neighboring digit is removed instead
 *   (detected from `inputType`, so paste and IME input are unaffected).
 * - Prop sync rule: the text is rewritten from `value` only when the prop
 *   changes (by `syncKey`), the field is not focused, and the current text does
 *   not already `match` the value. `value === undefined` never syncs. A
 *   controlled `null` therefore clears a valid entry but keeps a draft that
 *   `matches` treats as in progress.
 */
export function useMaskedInput<V>(options: UseMaskedInputOptions<V>) {
  const { value, format, toText, matches, onTextChange, normalize } = options;
  const syncKey = "syncKey" in options ? options.syncKey : value;
  const [text, setText] = useState(() => toText(value));
  const ref = useRef<HTMLInputElement>(null);
  const focused = useRef(false);
  const pendingCaret = useRef<number | null>(null);
  const previousKey = useRef(syncKey);
  const [renderCount, rerender] = useReducer((n: number) => n + 1, 0);

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    ref.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [text, renderCount]);

  useEffect(() => {
    if (Object.is(previousKey.current, syncKey)) return;
    previousKey.current = syncKey;
    if (focused.current || value === undefined) return;
    setText((current) => (matches(current, value) ? current : toText(value)));
    // The latest callbacks are read; only a key change triggers a sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    let raw = event.target.value;
    let caret = event.target.selectionStart ?? raw.length;
    const inputType = (event.nativeEvent as InputEvent).inputType;
    let result = format(raw, caret);
    if (result.text === text && raw.length === text.length - 1) {
      if (inputType === "deleteContentBackward" && caret > 0) {
        raw = raw.slice(0, caret - 1) + raw.slice(caret);
        caret -= 1;
        result = format(raw, caret);
      } else if (inputType === "deleteContentForward") {
        raw = raw.slice(0, caret) + raw.slice(caret + 1);
        result = format(raw, caret);
      }
    }
    pendingCaret.current = result.caret;
    setText(result.text);
    onTextChange?.(result.text);
    rerender();
  }

  const inputProps: MaskedInputProps = {
    ref,
    value: text,
    onChange: handleChange,
    onFocus() {
      focused.current = true;
    },
    onBlur() {
      focused.current = false;
      if (normalize) setText(normalize);
    },
  };

  return { text, setText, inputProps };
}

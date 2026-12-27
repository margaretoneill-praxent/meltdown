import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TextInput } from "./TextInput";

function css(name: string): string {
  return readFileSync(resolve(__dirname, name), "utf8");
}

function Controlled(props: { onChange?: (text: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <TextInput
      label="Loan name"
      value={value}
      onChange={(text) => {
        setValue(text);
        props.onChange?.(text);
      }}
    />
  );
}

describe("TextInput label and value (Req 4.2, 3.13)", () => {
  it("associates the label with the input through a generated id", () => {
    render(<TextInput label="Loan name" value="" onChange={() => {}} />);
    const input = screen.getByLabelText("Loan name");
    expect(input.tagName).toBe("INPUT");
    expect(input).toHaveAttribute("type", "text");
    expect(input.id).not.toBe("");
  });

  it("uses a caller-supplied id", () => {
    render(
      <TextInput label="Loan name" value="" onChange={() => {}} id="my-id" />,
    );
    expect(screen.getByLabelText("Loan name")).toHaveAttribute("id", "my-id");
  });

  it("shows the value and passes inputMode, maxLength and placeholder through", () => {
    render(
      <TextInput
        label="Months"
        value="360"
        onChange={() => {}}
        inputMode="numeric"
        maxLength={3}
        placeholder="e.g. 360"
      />,
    );
    const input = screen.getByLabelText("Months");
    expect(input).toHaveValue("360");
    expect(input).toHaveAttribute("inputmode", "numeric");
    expect(input).toHaveAttribute("maxlength", "3");
    expect(input).toHaveAttribute("placeholder", "e.g. 360");
  });

  it("reports the typed text through onChange (Req 4.2)", async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    await userEvent.type(screen.getByLabelText("Loan name"), "Main");
    expect(onChange).toHaveBeenLastCalledWith("Main");
    expect(screen.getByLabelText("Loan name")).toHaveValue("Main");
  });
});

describe("TextInput required marker (Req 4.2, 3.13)", () => {
  it("shows a hidden-from-readers marker and aria-required when required", () => {
    render(<TextInput label="Name" value="" onChange={() => {}} required />);
    const input = screen.getByLabelText(/Name/);
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toBeRequired();
    const marker = document.querySelector(".meltdown-text-input__required");
    expect(marker).toHaveTextContent("*");
    expect(marker).toHaveAttribute("aria-hidden", "true");
  });

  it("shows neither marker nor aria-required when optional", () => {
    render(<TextInput label="Name" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-required");
    expect(document.querySelector(".meltdown-text-input__required")).toBeNull();
  });
});

describe("TextInput errors and describedBy (Req 4.2, 3.13)", () => {
  it("renders errors in an ErrorList after the input and sets aria-invalid", () => {
    render(
      <TextInput
        label="Name"
        value="1"
        onChange={() => {}}
        errors={["Bad name"]}
      />,
    );
    const input = screen.getByLabelText("Name");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const list = screen.getByRole("list");
    expect(list).toHaveTextContent("Bad name");
    expect(
      input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(input.parentElement).toHaveClass("meltdown-text-input--error");
  });

  it("is not invalid and renders no list without errors", () => {
    render(<TextInput label="Name" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByLabelText("Name")).not.toHaveAttribute(
      "aria-describedby",
    );
  });

  it("lists caller help ids first, then the error list id", () => {
    render(
      <TextInput
        label="Name"
        value=""
        onChange={() => {}}
        describedBy="help-a help-b"
        errors={["Bad"]}
      />,
    );
    const input = screen.getByLabelText("Name");
    const list = screen.getByRole("list");
    expect(input.getAttribute("aria-describedby")).toBe(
      `help-a help-b ${list.id}`,
    );
  });

  it("lists only the caller ids when there are no errors", () => {
    render(
      <TextInput
        label="Name"
        value=""
        onChange={() => {}}
        describedBy="help-a"
      />,
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "aria-describedby",
      "help-a",
    );
  });
});

describe("TextInput.css shares the approved field rules (Req 4.2, 3.12, 3.13, 3.14)", () => {
  const source = css("inputField.css");
  const component = css("TextInput.tsx");
  const money = css("MoneyInput.tsx");

  it("TextInput and MoneyInput both load the shared field stylesheet", () => {
    expect(component).toMatch(/import "\.\/inputField\.css"/);
    expect(money).toMatch(/import "\.\/inputField\.css"/);
  });

  it("the field, label, required and error rules name both blocks", () => {
    for (const block of ["text", "money"]) {
      const root = `.meltdown-${block}-input`;
      for (const needle of [
        `${root}__field`,
        `${root}__label`,
        `${root}__required`,
        `${root}--error ${root}__field`,
      ]) {
        expect(source).toContain(needle);
      }
    }
  });

  it("has exactly one focus rule using the ring tokens (Req 3.14)", () => {
    const rules =
      source.match(/[^{}]*:focus(?:-visible)?[^{]*\{[^}]*\}/g) ?? [];
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain(".meltdown-text-input__field:focus-visible");
    expect(rules[0]).toContain(".meltdown-money-input__field:focus-visible");
    expect(rules[0]).toMatch(
      /outline:\s*var\(--meltdown-focus-ring-width\)\s+solid\s+var\(--meltdown-color-focus-ring\)/,
    );
    expect(source).not.toMatch(/:focus-within|box-shadow/);
  });

  it("uses the Error Color at strong width in the error state (Req 3.13)", () => {
    expect(source).toMatch(
      /border:\s*var\(--meltdown-border-width-strong\)\s+solid\s+var\(--meltdown-color-error\)/,
    );
  });

  it("has no color, px, font or dashed literals, only tokens (Req 3.3, 3.12)", () => {
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/\brgba?\(/);
    expect(source).not.toMatch(/\d+px/);
    expect(source).not.toMatch(/dashed|dotted/);
    for (const m of source.matchAll(/font-family\s*:\s*([^;]+);/g)) {
      expect(m[1]).toMatch(/var\(--meltdown-font-/);
    }
  });
});

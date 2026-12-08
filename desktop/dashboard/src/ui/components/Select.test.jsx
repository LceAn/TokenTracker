import React from "react";
import { useState } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Select } from "./Select.jsx";

// Choices as a test reads them: by these names, not by what they would say.
const PLAIN = [
  { value: "a", label: "ALPHA" },
  { value: "b", label: "BETA", disabled: true },
];
const WITH_ADDRESS = [
  { value: "official", label: "NAME_OFFICIAL", description: "ADDRESS_OFFICIAL" },
  { value: "own", label: "NAME_OWN" },
];

function Harness({ options, valueDescription = null }) {
  const [value, setValue] = useState(options[0].value);
  return (
    <>
      <Select
        value={value}
        onValueChange={setValue}
        options={options}
        ariaLabel="CHOICES"
        valueDescription={valueDescription}
      />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

afterEach(cleanup);

describe("Select", () => {
  it("lists each choice on one line when there is nothing more to say of it", async () => {
    const user = userEvent.setup();
    render(<Harness options={PLAIN} />);
    const button = screen.getByRole("combobox", { name: "CHOICES" });
    expect(button.textContent).toBe("ALPHA");
    // Not until it is opened.
    expect(screen.queryByRole("listbox")).toBeNull();

    await user.click(button);
    const listbox = await screen.findByRole("listbox", { name: "CHOICES" });
    const options = within(listbox).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["ALPHA", "BETA"]);
    expect(within(listbox).getByRole("option", { name: "BETA" })).toHaveAttribute("aria-disabled", "true");

    await user.click(within(listbox).getByRole("option", { name: "ALPHA" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("says a choice's address under its name in the list, and beside the name on the button", async () => {
    const user = userEvent.setup();
    render(<Harness options={WITH_ADDRESS} valueDescription="ADDRESS_SUFFIX" />);
    const button = screen.getByRole("combobox", { name: "CHOICES" });
    expect(button.textContent).toBe("NAME_OFFICIALADDRESS_SUFFIX");
    expect(button.textContent).not.toContain("ADDRESS_OFFICIAL");

    await user.click(button);
    const listbox = await screen.findByRole("listbox", { name: "CHOICES" });
    const [official, own] = within(listbox).getAllByRole("option");
    // The address is a line of its own under the name, in the muted way.
    expect(official.textContent).toBe("NAME_OFFICIALADDRESS_OFFICIAL");
    const lines = [...official.querySelector("span.flex-1").children];
    expect(lines.map((node) => node.textContent)).toEqual(["NAME_OFFICIAL", "ADDRESS_OFFICIAL"]);
    expect(lines[1].className).toContain("text-[11px]");
    expect(lines[0].className).not.toContain("text-[11px]");
    // A choice with no address keeps its single line.
    expect(own.textContent).toBe("NAME_OWN");

    await user.click(own);
    expect(screen.getByTestId("value").textContent).toBe("own");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

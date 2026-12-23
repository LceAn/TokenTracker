import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteThemeButton } from "./SiteThemeButton.jsx";

// This fork: the light/dark switch of the site's pages. The tests hold which
// look it offers on a page of each look, and that one press asks for that one.
vi.mock("../../lib/copy", () => ({ copy: (key) => key }));

const theme = vi.hoisted(() => ({ resolvedTheme: "light", setTheme: vi.fn() }));
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => theme }));

beforeEach(() => {
  theme.resolvedTheme = "light";
  theme.setTheme.mockReset();
});

describe("SiteThemeButton (this fork)", () => {
  it("on a light page offers the dark look, and asks for it when pressed", () => {
    render(<SiteThemeButton />);
    const button = screen.getByRole("button", { name: "public.theme.toDark" });
    expect(button).toHaveAttribute("data-theme-toggle", "light");
    expect(button).toHaveAttribute("title", "public.theme.toDark");
    fireEvent.click(button);
    expect(theme.setTheme).toHaveBeenCalledTimes(1);
    expect(theme.setTheme).toHaveBeenCalledWith("dark");
  });

  it("on a dark page offers the light one", () => {
    theme.resolvedTheme = "dark";
    render(<SiteThemeButton />);
    const button = screen.getByRole("button", { name: "public.theme.toLight" });
    expect(button).toHaveAttribute("data-theme-toggle", "dark");
    fireEvent.click(button);
    expect(theme.setTheme).toHaveBeenCalledWith("light");
  });

  it("tells the look it stands in by its tone, and says nothing a reader would hear twice", () => {
    const { container } = render(<SiteThemeButton tone="sky" className="ml-2" />);
    const button = container.querySelector("button");
    expect(button.className).toContain("ml-2");
    // Its name is its label alone: the picture inside is kept out of the name.
    expect(button.querySelectorAll("[aria-hidden]").length).toBeGreaterThan(0);
    expect(button.getAttribute("aria-label")).toBe(button.getAttribute("title"));
  });
});

import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeaturesPage } from "./FeaturesPage.jsx";

const guide = vi.hoisted(() => ({ publicPage: undefined }));
vi.mock("../lib/copy", () => ({ copy: (key) => key }));
vi.mock("../components/settings/FeatureGuide.jsx", () => ({
  FeatureGuide: ({ publicPage }) => {
    guide.publicPage = publicPage;
    return <p>the guide</p>;
  },
}));

// The public page is a title and the guide of the app's About pages, said as
// a page of the site: nothing of its own but the title and the wider layout.
describe("FeaturesPage", () => {
  it("is titled with what the community edition adds, over the guide as a public page", () => {
    render(<FeaturesPage />);
    expect(screen.getByRole("heading", { level: 1, name: "features.title" })).toBeInTheDocument();
    expect(screen.getByText("the guide")).toBeInTheDocument();
    expect(guide.publicPage).toBe(true);
  });
});

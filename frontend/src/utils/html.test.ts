import { sanitize, stripHtml, trimEdgeEmptyParagraphs, trimTrailingEmptyParagraphs } from "./html";

describe("html utils", () => {
  test("stripHtml returns plain text without script or style content", () => {
    expect(stripHtml("<p>Hello <b>world</b></p>").trim()).toBe("Hello world");
    expect(stripHtml("<p>Hello<br>world</p>").trim()).toBe("Hello world");
    expect(
      stripHtml("<p>One</p><p>Two</p><script>alert(1)</script><style>body{}</style>").trim(),
    ).toBe("One Two");
  });

  test("stripHtml handles empty input", () => {
    expect(stripHtml()).toBe("");
  });

  test("sanitize removes script tags but keeps safe markup", () => {
    const result = sanitize("<p>Hi</p><script>alert(1)</script>");
    expect(result).toContain("<p>Hi</p>");
    expect(result).not.toContain("script");

    const tableHtml = "<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Alice</td></tr></tbody></table>";
    const sanitizedTable = sanitize(tableHtml);
    expect(sanitizedTable).toContain("<table>");
    expect(sanitizedTable).toContain("<th>Name</th>");
    expect(sanitizedTable).toContain("<td>Alice</td>");
  });

  test("trimTrailingEmptyParagraphs removes trailing blank paragraphs only", () => {
    expect(
      trimTrailingEmptyParagraphs("<p>First</p><p></p><p>Second</p><p></p><p>   </p>"),
    ).toBe("<p>First</p><p></p><p>Second</p>");
  });

  test("trimEdgeEmptyParagraphs removes leading and trailing blank paragraphs while preserving middle ones", () => {
    expect(
      trimEdgeEmptyParagraphs("<p></p><p>   </p><p><br></p><p>First</p><p></p><p>Second</p><p></p><p>   </p>"),
    ).toBe("<p>First</p><p></p><p>Second</p>");
    expect(trimEdgeEmptyParagraphs("<p><img src=\"/a.png\" alt=\"a\"></p><p></p>")).toBe(
      "<p><img src=\"/a.png\" alt=\"a\"></p>",
    );
  });
});

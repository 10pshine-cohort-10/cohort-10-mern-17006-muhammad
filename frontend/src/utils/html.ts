import DOMPurify from "dompurify";

export const stripHtml = (html = "") => {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  body.querySelectorAll("script, style").forEach((element) => element.remove());
  body
    .querySelectorAll(
      "address, article, aside, blockquote, br, dd, div, dl, dt, fieldset, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hr, li, main, nav, ol, p, pre, section, table, tbody, td, tfoot, th, thead, tr, ul",
    )
    .forEach((element) => element.after(" "));
  return body.textContent || "";
};

export const sanitize = (html = "") => DOMPurify.sanitize(html);

export const trimTrailingEmptyParagraphs = (html = "") => {
  const body = new DOMParser().parseFromString(html, "text/html").body;

  while (body.lastElementChild?.tagName === "P") {
    const paragraph = body.lastElementChild;
    const hasMedia = paragraph.querySelector(
      "img, video, audio, iframe, canvas, object, embed",
    );
    if (paragraph.textContent?.trim() || hasMedia) break;
    paragraph.remove();
  }

  return body.innerHTML;
};

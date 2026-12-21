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

const isEmptyParagraph = (element: Element | null): element is HTMLParagraphElement => {
  if (element?.tagName !== "P") return false;
  const hasMedia = element.querySelector(
    "img, video, audio, iframe, canvas, object, embed",
  );
  return !element.textContent?.trim() && !hasMedia;
};

const hasTrailingNonWhitespaceNode = (element: Element): boolean => {
  let sibling = element.nextSibling;
  while (sibling) {
    if (sibling.nodeType !== Node.TEXT_NODE || sibling.textContent?.trim()) {
      return true;
    }
    sibling = sibling.nextSibling;
  }
  return false;
};

export const trimTrailingEmptyParagraphs = (html = "") => {
  const body = new DOMParser().parseFromString(html, "text/html").body;

  while (
    isEmptyParagraph(body.lastElementChild) &&
    !hasTrailingNonWhitespaceNode(body.lastElementChild)
  ) {
    body.lastElementChild.remove();
  }

  return body.innerHTML;
};

export const trimEdgeEmptyParagraphs = (html = "") => {
  const body = new DOMParser().parseFromString(html, "text/html").body;

  while (isEmptyParagraph(body.firstElementChild)) {
    body.firstElementChild.remove();
  }

  while (
    isEmptyParagraph(body.lastElementChild) &&
    !hasTrailingNonWhitespaceNode(body.lastElementChild)
  ) {
    body.lastElementChild.remove();
  }

  return body.innerHTML;
};

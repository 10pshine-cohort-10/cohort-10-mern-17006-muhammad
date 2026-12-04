import DOMPurify from "dompurify";

export const stripHtml = (html = "") =>
  new DOMParser().parseFromString(html, "text/html").body.textContent || "";

export const sanitize = (html = "") => DOMPurify.sanitize(html);

import { NotebookPen } from "lucide-react";
import { Link } from "react-router-dom";

interface BrandProps {
  linked?: boolean;
}

export default function Brand({ linked = true }: BrandProps) {
  const content = (
    <>
      <span className="brand-mark" aria-hidden="true">
        <NotebookPen />
      </span>
      <span>Notes</span>
    </>
  );

  if (!linked) {
    return <span className="brand">{content}</span>;
  }

  return (
    <Link to="/" className="brand" aria-label="Notes home">
      {content}
    </Link>
  );
}

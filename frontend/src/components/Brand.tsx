import { NotebookPen } from "lucide-react";
import { Link } from "react-router-dom";

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Notes home">
      <span className="brand-mark" aria-hidden="true">
        <NotebookPen />
      </span>
      <span>Notes</span>
    </Link>
  );
}

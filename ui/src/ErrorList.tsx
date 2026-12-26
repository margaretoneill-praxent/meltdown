import "./ErrorList.css";

export interface ErrorListProps {
  messages: string[];
  id?: string;
}

/** Renders nothing when empty; otherwise unbulleted Error Color lines, each with an icon (Req 3.13, 5.3, 9.4). */
export function ErrorList({ messages, id }: ErrorListProps) {
  if (messages.length === 0) return null;
  return (
    // role="list" keeps list semantics in browsers that drop them for list-style: none.
    <ul id={id} role="list" className="meltdown-error-list">
      {messages.map((message) => (
        <li key={message} className="meltdown-error-list__item">
          <svg
            className="meltdown-error-list__icon"
            viewBox="0 0 20 20"
            aria-hidden="true"
            focusable="false"
          >
            <circle
              cx="10"
              cy="10"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <line
              x1="10"
              y1="5.5"
              x2="10"
              y2="11"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="10" cy="14.5" r="1.25" fill="currentColor" />
          </svg>
          <span>{message}</span>
        </li>
      ))}
    </ul>
  );
}

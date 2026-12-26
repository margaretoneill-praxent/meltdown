import "./ErrorList.css";

export interface ErrorListProps {
  messages: string[];
  id?: string;
}

/** Renders nothing when empty; otherwise a list of error messages (Req 5.3, 9.4). */
export function ErrorList({ messages, id }: ErrorListProps) {
  if (messages.length === 0) return null;
  return (
    <ul id={id} className="meltdown-error-list">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

import "./AppErrorBoundary.css";
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Button, YetiMascot } from "@meltdown/ui";

export interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  failed: boolean;
}

/**
 * App-only component: catches render errors anywhere below it and shows a
 * friendly screen with a Reload button instead of a blank page (Req 1.6).
 * The error is never sent anywhere (Req 1.4), and neither its message nor its
 * stack is shown to the user.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Local console only, and only while developing.
    if (import.meta.env.DEV) {
      console.error("Meltdown render error", error, info.componentStack);
    }
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="meltdown-error-screen">
        <div
          className="meltdown-panel meltdown-error-screen__panel"
          role="alert"
        >
          <YetiMascot size="sm" />
          <h1 className="meltdown-error-screen__heading">
            Something went wrong
          </h1>
          <p className="meltdown-error-screen__message">
            Meltdown hit an unexpected problem. Your saved inputs are still on
            this device. Reload the page to try again.
          </p>
          <Button label="Reload" onClick={() => window.location.reload()} />
        </div>
      </main>
    );
  }
}

import "./DisclaimerFooter.css";

/** App-only component: always-visible estimate disclosure (Req 15.1). */
export function DisclaimerFooter() {
  return (
    <footer className="meltdown-disclaimer">
      <p>
        Meltdown gives estimates only. Payoff dates, interest saved, and PMI
        figures are projections and may differ from your actual loan. Verify all
        numbers with your lender or servicer before making payment decisions.
      </p>
    </footer>
  );
}

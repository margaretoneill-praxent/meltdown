import type { Preview } from "@storybook/react";
import "@meltdown/tokens/fonts.css";
import "@meltdown/tokens/winter.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    viewport: {
      viewports: {
        mobile360: {
          name: "Mobile 360px",
          styles: { width: "360px", height: "740px" },
        },
        tablet768: {
          name: "Tablet 768px",
          styles: { width: "768px", height: "1024px" },
        },
      },
    },
  },
};

export default preview;

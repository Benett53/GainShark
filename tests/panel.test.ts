import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "./dom";

// the plugin SDK reads the host store when it loads
(window as unknown as Record<string, unknown>).__SHARKORD_STORE__ = {
  actions: {},
};

const settings = await import("../src/client/settings");
const { MasterPanel } = await import("../src/client/ui/master-volume");

const render = () => renderToStaticMarkup(createElement(MasterPanel));

describe("master popover", () => {
  test("offers the limiter and the reset without the settings page", () => {
    settings.resetAllBoosts();
    settings.setLimiter(true);

    expect(render()).toMatch(/type="checkbox"[^>]*checked=""/);
    expect(render()).not.toContain("Reset volumes above 100%");

    settings.setBoost("user-2", 150);
    settings.setBoost("userscreen-3", 180);
    settings.setLimiter(false);

    expect(render()).not.toContain('checked=""');
    expect(render()).toContain("Reset volumes above 100% (2)");

    settings.resetAllBoosts();
    settings.setLimiter(true);
  });
});

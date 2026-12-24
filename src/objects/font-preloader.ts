import { load } from "webfontloader";
import { getGlobals } from "../globals";
import { getMediaBaseUrl } from "@platform/utils/media";
import { addStyle } from "../utils/doom-utils/css-utils";

type LoadState = "notloaded" | "loading" | "loaded";

export class FontPreloader {
  protected states: { [key: string]: LoadState } = {};
  protected subscribers: { [key: string]: Function[] } = {};

  /**
   * Loads a font and resolves once it is available. Pass the weight the text uses,
   * otherwise Google serves only 400 and the browser fakes other weights.
   */
  public subscribe(fontFamily: string, weight?: string): Promise<void> {
    const numericWeight = toNumericWeight(weight);
    const key = numericWeight ? `${fontFamily}:${numericWeight}` : fontFamily;
    if (this.states[key] === "loaded") return Promise.resolve();

    let subscriptionResolve = function () {};
    const subscription = new Promise<void>((resolve) => {
      subscriptionResolve = resolve;
    });

    if (!this.subscribers[key]) this.subscribers[key] = [];
    this.subscribers[key].push(subscriptionResolve);

    if (!this.states[key]) {
      this.states[key] = "loading";
      this.loadFont(fontFamily, numericWeight, key);
    }
    return subscription;
  }

  private loadFont(fontFamily: string, weight?: string, key: string = fontFamily) {
    const fontObj = getGlobals()
      .getMyFonts?.()
      ?.find((font) => font.name === fontFamily);

    if (fontObj) {
      const fontFileName = fontObj.mediaSizes.find(
        (size) => size.sizeType === "original"
      )?.sourceFilename;

      if (fontFileName) {
        addStyle(`
          @font-face{
            font-family: "${fontFamily}";
            src: url("${getMediaBaseUrl(fontFileName)}");
          }
        `);
      }
    }

    const source = fontObj ? "custom" : "google";

    if (source === "google") {
      const family = fontFamily.replace(/ /g, "+");
      const url = (axis: string) =>
        `https://fonts.googleapis.com/css2?family=${family}${axis}&display=swap`;
      // Google answers 400 when the font has no such weight: fall back to the default one
      loadCSSContent(weight ? url(`:wght@${weight}`) : url(""))
        .catch(() => (weight ? loadCSSContent(url("")) : Promise.reject()))
        .catch(() => undefined)
        .then(() => this.onLoaded(key));
    } else {
      load({
        [source]: {
          families: [fontFamily],
        },
        classes: false,
        fontloading: (_familyName: string, _fvd: string) => {},
        fontactive: (_familyName: string, _fvd: string) => {
          this.onLoaded(key);
        },
      });
    }
  }

  private onLoaded(key: string) {
    this.states[key] = "loaded";
    const waiting = this.subscribers[key] ?? [];
    delete this.subscribers[key];
    waiting.forEach((f) => f());
  }
}

window.WSFontPreloader = new FontPreloader();

function loadCSSContent(url: string): Promise<void> {
  return fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`Font CSS ${response.status}`);
    const style = document.createElement("style");
    style.textContent = await response.text();
    document.head.appendChild(style);
  });
}

/** "700italic" → "700", "regular" / "italic" → "400", "bold" → "700"; undefined when unknown. */
export function toNumericWeight(weight?: string): string | undefined {
  if (!weight) return undefined;
  const value = weight.toLowerCase().replace("italic", "").trim();
  if (value === "" || value === "regular" || value === "normal") return "400";
  if (value === "bold") return "700";
  return /^[1-9]00$/.test(value) ? value : undefined;
}

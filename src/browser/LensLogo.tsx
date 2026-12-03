import { ORB_URL } from "../presence/orb";
import { HERO_URL } from "./heroLogo";

/** The Lens logo, as vector art so it stays crisp at any size and scale. Above 48px it is the website's
 *  hero art (docs/brand/lens-logo.svg, with its stars); smaller, the simplified small logo. */
export function LensLogo({ size = 22, className = "" }: { size?: number; className?: string }) {
  return <img className={`lb-logo ${className}`.trim()} src={size > 48 ? HERO_URL : ORB_URL} width={size} height={size} alt="" aria-hidden draggable={false} />;
}

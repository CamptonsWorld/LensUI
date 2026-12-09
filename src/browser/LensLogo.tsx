import { ORB_URL } from "../presence/orb";
import { HeroOrb } from "./HeroOrb";

/** The Lens logo, as vector art so it stays crisp at any size and scale. Above 48px it is the website's
 *  hero orb (docs/brand/lens-logo.svg, with its stars), alive the way the site's is (HeroOrb.tsx); smaller,
 *  the simplified small logo, a plain image that costs nothing. */
export function LensLogo({ size = 22, className = "" }: { size?: number; className?: string }) {
  if (size > 48) return <HeroOrb size={size} className={`lb-logo ${className}`.trim()} />;
  return <img className={`lb-logo ${className}`.trim()} src={ORB_URL} width={size} height={size} alt="" aria-hidden draggable={false} />;
}

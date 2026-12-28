import { Icon, type IconName } from "./Icon";
import styles from "./IconTile.module.css";

export type Tone = "violet" | "green" | "amber" | "rose" | "blue" | "ochre";

/** A pale square tile with a deep glyph: marks a category of thing. */
export function IconTile({
  icon,
  tone,
  size = "md",
}: {
  icon: IconName;
  tone: Tone;
  size?: "sm" | "md" | "lg";
}) {
  const glyph = size === "sm" ? 16 : size === "lg" ? 22 : 18;
  return (
    <span className={`${styles.tile} ${styles[tone]} ${styles[size]}`}>
      <Icon name={icon} size={glyph} />
    </span>
  );
}

import { type ReactNode, useState } from "react";
import {
  Pressable,
  type PressableProps,
  Text as RNText,
  type TextProps as RNTextProps,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { Icon, type IconName } from "./marks";
import { FONTS, type Palette, useColors } from "./theme";

const TEXT = StyleSheet.create({
  display: { fontFamily: FONTS.display, fontSize: 38, lineHeight: 46 },
  heading: { fontFamily: FONTS.display, fontSize: 24, lineHeight: 31 },
  // The last letter leans out of its box.
  hand: { fontFamily: FONTS.hand, fontSize: 22, lineHeight: 27, paddingRight: 4 },
  body: { fontFamily: FONTS.body, fontSize: 16, lineHeight: 25 },
  label: { fontFamily: FONTS.bold, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20 },
});

export function Text({
  kind = "body",
  color = "ink",
  style,
  ...props
}: RNTextProps & { kind?: keyof typeof TEXT; color?: keyof Palette }) {
  const colors = useColors();
  return <RNText {...props} style={[TEXT[kind], { color: colors[color] }, style]} />;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 18,
  },
  control: { minHeight: 50, borderWidth: 1, borderRadius: 4, paddingHorizontal: 15 },
  note: { marginTop: 6 },
  label: { marginBottom: 6 },
  round: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 14,
  },
});

export function Button({
  title,
  icon,
  isPrimary = false,
  disabled,
  style,
  ...props
}: Omit<PressableProps, "children" | "style"> & {
  title: string;
  icon?: IconName;
  isPrimary?: boolean;
  style?: object;
}) {
  const colors = useColors();
  const color = isPrimary ? "sheet" : "ink";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...props}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isPrimary ? colors.ink : pressed ? colors.wash : colors.sheet,
          borderColor: isPrimary ? colors.ink : colors.rule,
          opacity: disabled ? 0.6 : pressed && isPrimary ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={18} color={colors[color]} />}
      <Text kind="label" color={color} style={{ fontSize: 15 }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  isFilled,
  ...props
}: Omit<PressableProps, "children" | "style"> & {
  icon: IconName;
  label: string;
  isFilled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.round}
      {...props}
    >
      <Icon name={icon} isFilled={isFilled} />
    </Pressable>
  );
}

function Note({ error, hint }: { error?: string; hint?: string }) {
  const note = error ?? hint;
  if (!note) return null;
  return (
    <Text
      kind="small"
      color={error ? "alert" : "inkSoft"}
      accessibilityLiveRegion={error ? "polite" : "none"}
      style={styles.note}
    >
      {note}
    </Text>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View>
      <Text kind="label" style={styles.label}>
        {label}
      </Text>
      {children}
      <Note error={error} hint={hint} />
    </View>
  );
}

export function TextField({
  label,
  error,
  hint,
  multiline,
  style,
  ...props
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  const colors = useColors();
  const [isFocused, setIsFocused] = useState(false);
  return (
    <Field label={label} error={error} hint={hint}>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.inkSoft}
        selectionColor={colors.inkSoft}
        cursorColor={colors.ink}
        multiline={multiline}
        {...props}
        onFocus={(event) => {
          setIsFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          props.onBlur?.(event);
        }}
        style={[
          TEXT.body,
          styles.control,
          {
            color: colors.ink,
            backgroundColor: colors.sheet,
            borderColor: error ? colors.alert : isFocused ? colors.ink : colors.rule,
          },
          multiline && { minHeight: 120, paddingVertical: 12, textAlignVertical: "top" },
          style,
        ]}
      />
    </Field>
  );
}

/** Looks like a field and opens something, such as the calendar. */
export function PickerField({
  label,
  value,
  icon,
  error,
  hint,
  onPress,
}: {
  label: string;
  value: string;
  icon: IconName;
  error?: string;
  hint?: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Field label={label} error={error} hint={hint}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.control,
          {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: pressed ? colors.wash : colors.sheet,
            borderColor: error ? colors.alert : colors.rule,
          },
        ]}
      >
        <Text>{value}</Text>
        <Icon name={icon} size={18} />
      </Pressable>
    </Field>
  );
}

/** One choice out of a few, all visible. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  options: { value: T; label: string; content?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  error?: string;
  hint?: string;
}) {
  const colors = useColors();
  return (
    <Field label={label} error={error} hint={hint}>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {options.map((option) => {
          const isChosen = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChange(option.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: isChosen ? colors.wash : colors.sheet,
                  borderColor: isChosen ? colors.ink : colors.rule,
                },
              ]}
            >
              {option.content ?? <Text kind={isChosen ? "label" : "small"}>{option.label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}

export function ErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <Text kind="small" color="alert" accessibilityLiveRegion="assertive">
      {children}
    </Text>
  );
}

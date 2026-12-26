import { formatDateTime, formatLocalDate, type LocalDate } from "@lifeline/shared";
import { describeSync, saveLocalProfile, serverSchema } from "@lifeline/sync-engine";
import { router } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Alert,
  Appearance,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Switch,
  ToastAndroid,
  View,
} from "react-native";
import { requestPinWidget } from "react-native-android-widget";
import { z } from "zod";
import { useArchive, useArchiveStatus } from "../../src/archive-context";
import { chooseAndRestore, saveBackup } from "../../src/backup";
import { hasReminder, readTheme, setReminder, THEMES, type Theme } from "../../src/preferences";
import { Button, Choice, ErrorText, PickerField, Text, TextField } from "../../src/ui/controls";
import { pickDate } from "../../src/ui/date-picker";
import { Header } from "../../src/ui/screen";
import { GUTTER, useColors } from "../../src/ui/theme";
import { WIDGET_NAME } from "../../src/widget";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const count = (amount: number, one: string, many: string) =>
  `${amount} ${amount === 1 ? one : many}`;

export default function Settings() {
  const { profile } = useArchive();
  const scroller = useRef<ScrollViewInstance>(null);
  return (
    <View style={{ flex: 1 }}>
      <Header title="Settings" subtitle="Make this notebook yours." />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: GUTTER, paddingBottom: 48, gap: 36 }}
        >
          <SyncSection
            onSignedIn={() => {
              // The form is gone, and what replaces it is at the top.
              scroller.current?.scrollTo({ y: 0 });
              ToastAndroid.show("Signed in", ToastAndroid.SHORT);
            }}
          />
          <QuickAddSection />
          <Appearances />
          <Section title="Collections">
            <Button
              title="Manage collections"
              icon="folder"
              onPress={() => router.push("/collections")}
            />
          </Section>
          {/* Filled in again when a sync brings another name or birthday. */}
          <You key={`${profile.fullName}|${profile.birthday}`} />
          <Backup />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 14 }}>
      <Text kind="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Appearances() {
  const { archive } = useArchive();
  const [theme, setTheme] = useState<Theme>("unspecified");
  useEffect(() => {
    void readTheme(archive).then(setTheme);
  }, [archive]);
  return (
    <Section title="Appearance">
      <Choice<Theme>
        label="Colours"
        options={THEMES.map(({ value, label }) => ({ value, label }))}
        value={theme}
        onChange={(value) => {
          setTheme(value);
          Appearance.setColorScheme(value);
          void archive.store.write((changes) => changes.meta("theme", value));
        }}
      />
    </Section>
  );
}

function QuickAddSection() {
  const colors = useColors();
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    hasReminder().then(setIsOn).catch(console.warn);
  }, []);

  async function toggle(value: boolean) {
    setIsOn(value);
    const isAllowed = await setReminder(value).catch(() => false);
    if (!isAllowed) {
      setIsOn(false);
      Alert.alert(
        "Notifications are off",
        "Allow them for Lifeline in Android’s settings to get a reminder.",
      );
    }
  }

  return (
    <Section title="Quick add">
      <Text color="inkSoft">
        Keep a moment from your home screen, without opening the app first.
      </Text>
      <Button
        title="Put the widget on my home screen"
        icon="plus"
        onPress={async () => {
          const isPossible = await requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => false);
          if (!isPossible) {
            Alert.alert(
              "Add it by hand",
              "Hold an empty place on your home screen, choose Widgets, then Lifeline.",
            );
          }
        }}
      />
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Remind me every evening at 8"
        accessibilityState={{ checked: isOn }}
        onPress={() => toggle(!isOn)}
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ flex: 1 }}>Remind me every evening at 8</Text>
        <Switch
          value={isOn}
          onValueChange={toggle}
          importantForAccessibility="no"
          trackColor={{ true: colors.inkSoft, false: colors.tape }}
          thumbColor={isOn ? colors.ink : colors.inkSoft}
        />
      </Pressable>
    </Section>
  );
}

function You() {
  const { archive, profile } = useArchive();
  const [fullName, setFullName] = useState(profile.fullName);
  const [birthday, setBirthday] = useState<LocalDate | null>(profile.birthday);
  const [error, setError] = useState<string>();
  return (
    <Section title="You">
      <TextField
        label="Name"
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
        maxLength={120}
      />
      <PickerField
        label="Birthday (optional)"
        icon="calendar"
        value={birthday ? formatLocalDate(birthday) : "Not set"}
        hint="Your timeline begins here."
        onPress={() => pickDate(birthday ?? "1990-01-01", setBirthday)}
      />
      <ErrorText>{error}</ErrorText>
      <Button
        title="Save"
        onPress={async () => {
          try {
            await saveLocalProfile(archive.store, {
              fullName: fullName.trim(),
              birthday: birthday ?? undefined,
            });
            setError(undefined);
            ToastAndroid.show("Saved", ToastAndroid.SHORT);
          } catch (problem) {
            setError(message(problem));
          }
        }}
      />
    </Section>
  );
}

function Backup() {
  const { archive, profile } = useArchive();
  const [working, setWorking] = useState<string>();
  const [result, setResult] = useState<string>();
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<string | undefined>) {
    setWorking("Preparing…");
    setResult(undefined);
    setError(undefined);
    try {
      setResult(await action());
    } catch (problem) {
      console.warn(problem);
      setError(message(problem));
    } finally {
      setWorking(undefined);
    }
  }

  return (
    <Section title="Backup">
      <Text color="inkSoft">
        One ZIP file with all your words, photographs and videos. It isn’t encrypted, so keep it
        somewhere private. Restoring only adds what is missing.
      </Text>
      {/* Above the buttons: below them it can be out of sight. */}
      {(working ?? result) && (
        <Text kind="small" accessibilityLiveRegion="polite">
          {working ?? result}
        </Text>
      )}
      <ErrorText>{error}</ErrorText>
      <Button
        title="Save a backup"
        disabled={Boolean(working)}
        onPress={() =>
          run(async () => {
            const { memories, files } = await saveBackup(archive, profile, ({ done, total }) =>
              setWorking(`Saving file ${done + 1} of ${total}…`),
            );
            return `The backup has ${count(memories, "memory", "memories")} and ${count(files, "file", "files")}.`;
          })
        }
      />
      <Button
        title="Restore a backup"
        disabled={Boolean(working)}
        onPress={() =>
          run(async () => {
            const restored = await chooseAndRestore(archive, ({ done, total }) =>
              setWorking(`Restoring memory ${done + 1} of ${total}…`),
            );
            if (!restored) return undefined;
            const { added, skipped } = restored;
            return `Restored: ${added}. Already here: ${skipped}.`;
          })
        }
      />
    </Section>
  );
}

function SyncSection({ onSignedIn }: { onSignedIn: () => void }) {
  const { archive } = useArchive();
  const status = useArchiveStatus();
  const { email, state, pending, lastSyncedAt } = status;

  function erase() {
    Alert.alert(
      "Remove this archive from the phone?",
      pending > 0
        ? `${pending} changes were never synced and will be lost for good. Save a backup first to keep them.`
        : "What was synced stays in the other account.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove archive",
          style: "destructive",
          onPress: () => {
            archive.erase().catch((error) => Alert.alert("That didn’t work", message(error)));
          },
        },
      ],
    );
  }

  return (
    <Section title="Sync">
      <View>
        <Text kind="hand" accessibilityLiveRegion="polite">
          {describeSync(status, "phone")}
        </Text>
        {lastSyncedAt && (
          <Text kind="small" color="inkSoft">
            Last synced {formatDateTime(lastSyncedAt)}.
          </Text>
        )}
      </View>
      {state === "other-account" && (
        <>
          <Text>
            This phone holds the archive of another account, so nothing is synced. Sign out and use
            that account, or remove the archive from this phone.
          </Text>
          <Button title="Remove from this phone" onPress={erase} />
        </>
      )}
      {email && state !== "signed-out" ? (
        <>
          <Text>Signed in as {email}.</Text>
          <Button
            title="Sync now"
            disabled={state === "syncing"}
            onPress={() => void archive.syncNow()}
          />
          <Button title="Sign out" onPress={() => void archive.signOut()} />
        </>
      ) : (
        <SignIn onSignedIn={onSignedIn} />
      )}
    </Section>
  );
}

const signInSchema = z.object({
  url: serverSchema.shape.url,
  key: serverSchema.shape.key,
  email: z.string().trim().min(1, { error: "Enter your email." }),
  password: z.string().min(1, { error: "Enter your password." }),
});

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const { archive } = useArchive();
  const { server, email: known } = useArchiveStatus();
  const [email, setEmail] = useState(known ?? "");
  const [password, setPassword] = useState("");
  const [url, setUrl] = useState(server?.url ?? "");
  const [key, setKey] = useState(server?.key ?? "");
  const [isServerOpen, setIsServerOpen] = useState(!server);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);

  async function signIn() {
    const input = signInSchema.safeParse({ url, key, email, password });
    const found = input.success ? {} : z.flattenError(input.error).fieldErrors;
    setErrors(found);
    setError(undefined);
    if (!input.success) {
      if (found.url || found.key) setIsServerOpen(true);
      return;
    }
    setIsWorking(true);
    try {
      const { email, password, ...server } = input.data;
      await archive.signIn(server, email, password);
      onSignedIn();
    } catch (problem) {
      setError(message(problem));
      setIsWorking(false);
    }
  }

  return (
    <>
      <Text color="inkSoft">
        Sign in to see the same archive on your computer and on the web. Everything keeps working
        without an account, on this phone only.
      </Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email?.[0]}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        error={errors.password?.[0]}
      />
      {isServerOpen ? (
        <>
          <TextField
            label="Server address"
            value={url}
            onChangeText={setUrl}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://your-project.supabase.co"
            error={errors.url?.[0]}
          />
          <TextField
            label="Publishable key"
            value={key}
            onChangeText={setKey}
            autoCapitalize="none"
            autoCorrect={false}
            hint="From your Supabase project, under API keys."
            error={errors.key?.[0]}
          />
        </>
      ) : (
        <Button title="Use another server" onPress={() => setIsServerOpen(true)} />
      )}
      <ErrorText>{error}</ErrorText>
      <Button
        isPrimary
        title={isWorking ? "Signing in…" : "Sign in"}
        disabled={isWorking}
        onPress={signIn}
      />
    </>
  );
}

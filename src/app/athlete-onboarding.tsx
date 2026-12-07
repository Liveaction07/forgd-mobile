
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";

import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

const GOALS = [
  { label: "Build Muscle", value: "build_muscle" },
  { label: "Lose Fat", value: "lose_fat" },
  { label: "Improve Endurance", value: "improve_endurance" },
  { label: "Increase Strength", value: "increase_strength" },
  { label: "General Fitness", value: "general_fitness" },
  { label: "Sports Performance", value: "sports_performance" },
];

const LEVELS = [
  { label: "Beginner", value: "beginner" },
  { label: "Intermediate", value: "intermediate" },
  { label: "Advanced", value: "advanced" },
];

const TRAINING_STYLES = [
  "Strength Training",
  "Bodybuilding",
  "HIIT",
  "Endurance",
  "Strength & Conditioning",
  "Hybrid Training",
];

export default function AthleteOnboarding() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [trainingStyle, setTrainingStyle] = useState("");
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load existing fitness details when the screen opens.
  useEffect(() => {
    if (authLoading) return;

    let active = true;

    async function loadProfile() {
      if (!user) {
        if (active) {
          setLoading(false);
          router.replace("/login");
        }
        return;
      }

      setLoading(true);

      const { data, error } = await supabase
        .from("athlete_details")
        .select("*")
        .eq("athlete_id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error("Loading fitness profile:", error);
        Alert.alert("Error", "Unable to load your fitness profile.");
      } else if (data) {
        setGoal(data.primary_goal ?? "");
        setLevel(data.experience_level ?? "");
        setDays(data.training_days_per_week ?? null);
        setTrainingStyle(data.preferred_training_style ?? "");
        setNotes(data.additional_notes ?? "");
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [user?.id, authLoading, router]);

  // Save new or updated fitness information.
  async function handleSave() {
    if (saving || !user) return;

    if (!goal || !level || days === null || !trainingStyle) {
      Alert.alert(
        "Missing Information",
        "Please complete all required fields."
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("athlete_details")
        .upsert(
          {
            athlete_id: user.id,
            primary_goal: goal,
            experience_level: level,
            training_days_per_week: days,
            preferred_training_style: trainingStyle,
            additional_notes: notes.trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "athlete_id" }
        );

      if (error) throw error;

      Alert.alert(
        "Profile Saved",
        "Your fitness information has been updated.",
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error) {
      console.error("Saving fitness profile:", error);
      Alert.alert(
        "Save Failed",
        "Unable to save your fitness profile."
      );
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#41e6b4" size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK</Text>
      </Pressable>

      <Text style={styles.title}>FITNESS PROFILE</Text>
      <Text style={styles.subtitle}>
        Help your coach personalize your training.
      </Text>

      <Text style={styles.label}>PRIMARY FITNESS GOAL *</Text>
      <View style={styles.options}>
        {GOALS.map((item) => (
          <Pressable
            key={item.value}
            style={[
              styles.option,
              goal === item.value && styles.selected,
            ]}
            onPress={() => setGoal(item.value)}
          >
            <Text
              style={[
                styles.optionText,
                goal === item.value && styles.selectedText,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>EXPERIENCE LEVEL *</Text>
      <View style={styles.options}>
        {LEVELS.map((item) => (
          <Pressable
            key={item.value}
            style={[
              styles.option,
              level === item.value && styles.selected,
            ]}
            onPress={() => setLevel(item.value)}
          >
            <Text
              style={[
                styles.optionText,
                level === item.value && styles.selectedText,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>TRAINING DAYS PER WEEK *</Text>
      <View style={styles.dayRow}>
        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
          <Pressable
            key={day}
            style={[
              styles.dayOption,
              days === day && styles.selected,
            ]}
            onPress={() => setDays(day)}
          >
            <Text
              style={[
                styles.optionText,
                days === day && styles.selectedText,
              ]}
            >
              {day}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>TRAINING STYLE *</Text>
      <View style={styles.options}>
        {TRAINING_STYLES.map((style) => (
          <Pressable
            key={style}
            style={[
              styles.option,
              trainingStyle === style && styles.selected,
            ]}
            onPress={() => setTrainingStyle(style)}
          >
            <Text
              style={[
                styles.optionText,
                trainingStyle === style && styles.selectedText,
              ]}
            >
              {style}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>ADDITIONAL NOTES</Text>
      <TextInput
        style={styles.notesInput}
        placeholder="Tell your coach about your training preferences..."
        placeholderTextColor="#777"
        value={notes}
        onChangeText={setNotes}
        multiline
        maxLength={1000}
        textAlignVertical="top"
      />

      <Pressable
        style={[
          styles.saveButton,
          saving && styles.disabled,
        ]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#080b0b" />
        ) : (
          <Text style={styles.saveText}>
            SAVE FITNESS PROFILE
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080b0b",
  },
  content: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 60,
  },
  centered: {
    flex: 1,
    backgroundColor: "#080b0b",
    justifyContent: "center",
    alignItems: "center",
  },
  backText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginBottom: 24,
  },
  title: {
    color: "#ffffff",
    fontSize: 27,
    fontWeight: "900",
  },
  subtitle: {
    color: "#a0aaa7",
    marginTop: 10,
    marginBottom: 28,
    fontSize: 14,
  },
  label: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
    marginTop: 24,
    marginBottom: 12,
  },
  options: {
    gap: 8,
  },
  option: {
    backgroundColor: "#111717",
    padding: 15,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#293232",
  },
  optionText: {
    color: "#ffffff",
    fontWeight: "600",
    textAlign: "center",
  },
  selected: {
    backgroundColor: "#41e6b4",
    borderColor: "#41e6b4",
  },
  selectedText: {
    color: "#080b0b",
  },
  dayRow: {
    flexDirection: "row",
    gap: 5,
  },
  dayOption: {
    flex: 1,
    backgroundColor: "#111717",
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#293232",
    alignItems: "center",
  },
  notesInput: {
    backgroundColor: "#111717",
    color: "#ffffff",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#293232",
    padding: 15,
    height: 110,
    fontSize: 14,
  },
  saveButton: {
    backgroundColor: "#41e6b4",
    padding: 18,
    borderRadius: 9,
    alignItems: "center",
    marginTop: 32,
  },
  saveText: {
    color: "#080b0b",
    fontWeight: "bold",
    letterSpacing: 1,
  },
  disabled: {
    opacity: 0.5,
  },
});

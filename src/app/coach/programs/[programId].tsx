import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../../../contexts/AuthContext";
import { supabase } from "../../../lib/supabase";

type Program = {
  id: string;
  name: string;
  description: string | null;
  duration_weeks: number;
};

type WorkoutDay = {
  id: string;
  week_number: number;
  day_number: number;
  title: string;
  notes: string | null;
};

export default function ProgramDetailsScreen() {
  const router = useRouter();

  const { programId } = useLocalSearchParams<{
    programId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [program, setProgram] = useState<Program | null>(null);
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [weekNumber, setWeekNumber] = useState("1");
  const [dayNumber, setDayNumber] = useState("1");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");

  const loadProgram = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !programId) {
      setProgram(null);
      setWorkoutDays([]);
      setErrorMessage("Unable to access this program.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // Load the program owned by the signed-in coach.
      const { data: programData, error: programError } = await supabase
        .from("workout_programs")
        .select("id, name, description, duration_weeks")
        .eq("id", programId)
        .eq("coach_id", user.id)
        .maybeSingle();

      if (programError) throw programError;

      if (!programData) {
        setProgram(null);
        setWorkoutDays([]);
        setErrorMessage("Program not found or you don't have access to it.");
        return;
      }

      // Load the days belonging to this program.
      const { data: daysData, error: daysError } = await supabase
        .from("workout_days")
        .select("id, week_number, day_number, title, notes")
        .eq("program_id", programId)
        .eq("coach_id", user.id)
        .order("week_number", { ascending: true })
        .order("day_number", { ascending: true });

      if (daysError) throw daysError;

      setProgram(programData);
      setWorkoutDays(daysData ?? []);
    } catch (error) {
      console.error("Load program error:", error);
      setProgram(null);
      setWorkoutDays([]);
      setErrorMessage("Unable to load this program.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, programId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadProgram();
    }, [loadProgram]),
  );

  async function handleAddWorkoutDay() {
    if (!user?.id || !program || saving) return;

    const week = Number(weekNumber);
    const day = Number(dayNumber);
    const workoutTitle = title.trim();

    if (!workoutTitle) {
      Alert.alert("Missing Title", "Please enter a workout title.");
      return;
    }

    if (
      weekNumber.trim() === "" ||
      !Number.isInteger(week) ||
      week < 1 ||
      week > program.duration_weeks
    ) {
      Alert.alert(
        "Invalid Week",
        `Enter a week between 1 and ${program.duration_weeks}.`,
      );
      return;
    }

    if (
      dayNumber.trim() === "" ||
      !Number.isInteger(day) ||
      day < 1 ||
      day > 7
    ) {
      Alert.alert("Invalid Day", "Enter a day between 1 and 7.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.from("workout_days").insert({
        coach_id: user.id,
        program_id: program.id,
        week_number: week,
        day_number: day,
        title: workoutTitle,
        notes: notes.trim() || null,
      });

      if (error) {
        // PostgreSQL unique-constraint violation.
        if (error.code === "23505") {
          Alert.alert(
            "Workout Day Already Exists",
            `Week ${week}, Day ${day} already has a workout.`,
          );
          return;
        }

        throw error;
      }

      setTitle("");
      setNotes("");
      setShowForm(false);

      await loadProgram();
    } catch (error) {
      console.error("Add workout day error:", error);

      Alert.alert("Unable to Add Workout", "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading program...</Text>
      </View>
    );
  }

  if (errorMessage || !program) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {errorMessage || "Program not found."}
        </Text>

        <Pressable onPress={loadProgram}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>BACK TO PROGRAMS</Text>
        </Pressable>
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
        <Text style={styles.backText}>← BACK TO PROGRAMS</Text>
      </Pressable>

      <Text style={styles.title}>{program.name}</Text>

      <Text style={styles.subtitle}>
        {program.duration_weeks}{" "}
        {program.duration_weeks === 1 ? "WEEK" : "WEEKS"}
      </Text>

      {!!program.description && (
        <Text style={styles.description}>{program.description}</Text>
      )}

      {/* ASSIGN PROGRAM BUTTON */}
      <Pressable
        style={styles.assignButton}
        onPress={() =>
          router.push({
            pathname: "/coach/programs/assign/[programId]",
            params: { programId: program.id },
          })
        }
        accessibilityRole="button"
      >
        <Text style={styles.assignButtonText}>ASSIGN PROGRAM</Text>
      </Pressable>

      <Pressable
        style={styles.addButton}
        disabled={saving}
        onPress={() => setShowForm((current) => !current)}
      >
        <Text style={styles.addButtonText}>
          {showForm ? "CANCEL" : "+ ADD WORKOUT DAY"}
        </Text>
      </Pressable>

      {showForm && (
        <View style={styles.form}>
          <Text style={styles.label}>Week Number *</Text>
          <TextInput
            style={styles.input}
            value={weekNumber}
            onChangeText={setWeekNumber}
            keyboardType="number-pad"
            placeholder="e.g. 1"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Day Number *</Text>
          <TextInput
            style={styles.input}
            value={dayNumber}
            onChangeText={setDayNumber}
            keyboardType="number-pad"
            placeholder="1 through 7"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Workout Title *</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Strength & Conditioning"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Notes</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Optional notes for this workout"
            placeholderTextColor="#777777"
            multiline
            textAlignVertical="top"
            editable={!saving}
          />

          <Pressable
            style={[styles.saveButton, saving && styles.disabled]}
            onPress={handleAddWorkoutDay}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.saveButtonText}>SAVE WORKOUT DAY</Text>
            )}
          </Pressable>
        </View>
      )}

      <Text style={styles.sectionTitle}>
        WORKOUT DAYS ({workoutDays.length})
      </Text>

      {workoutDays.length === 0 ? (
        <Text style={styles.emptyText}>No workout days added yet.</Text>
      ) : (
        workoutDays.map((workoutDay) => (
          <Pressable
            key={workoutDay.id}
            style={styles.dayCard}
            onPress={() =>
              router.push({
                pathname: "/coach/programs/workout/[workoutDayId]",
                params: { workoutDayId: workoutDay.id },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Open ${workoutDay.title}`}
          >
            <Text style={styles.dayLabel}>
              WEEK {workoutDay.week_number} · DAY {workoutDay.day_number}
            </Text>

            <Text style={styles.dayTitle}>{workoutDay.title}</Text>

            {!!workoutDay.notes && (
              <Text style={styles.dayNotes}>{workoutDay.notes}</Text>
            )}

            <Text style={styles.comingSoon}>TAP TO VIEW EXERCISES →</Text>
          </Pressable>
        ))
      )}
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
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    color: "#41e6b4",
    marginTop: 12,
  },
  errorText: {
    color: "#ff7777",
    textAlign: "center",
    marginBottom: 20,
  },
  actionText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 16,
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
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
    marginTop: 10,
  },
  description: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 12,
  },
  addButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 9,
    padding: 16,
    alignItems: "center",
    marginTop: 28,
  },
  addButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  form: {
    backgroundColor: "#111717",
    borderRadius: 12,
    padding: 18,
    marginTop: 18,
  },
  label: {
    color: "#ffffff",
    fontWeight: "bold",
    marginTop: 14,
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#080b0b",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    padding: 14,
    color: "#ffffff",
  },
  multiline: {
    height: 100,
  },
  saveButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  saveButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  disabled: {
    opacity: 0.5,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 36,
    marginBottom: 16,
  },
  dayCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginBottom: 12,
  },
  dayLabel: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
  },
  dayTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "bold",
    marginTop: 8,
  },
  dayNotes: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 10,
  },
  comingSoon: {
    color: "#777777",
    fontSize: 12,
    marginTop: 16,
  },
  emptyText: {
    color: "#999999",
    textAlign: "center",
    marginTop: 24,
  },

  assignButton: {
    borderWidth: 2,
    borderColor: "#41e6b4",
    borderRadius: 9,
    padding: 16,
    alignItems: "center",
    marginTop: 28,
  },

  assignButtonText: {
    color: "#41e6b4",
    fontWeight: "bold",
  },
});

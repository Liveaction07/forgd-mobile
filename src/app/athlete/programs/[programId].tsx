import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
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

export default function AthleteProgramDetails() {
  const router = useRouter();

  const { programId } = useLocalSearchParams<{
    programId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [program, setProgram] = useState<Program | null>(null);
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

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
      // Confirm the current athlete has an assignment.
      const { data: assignment, error: assignmentError } = await supabase
        .from("program_assignments")
        .select("program_id")
        .eq("program_id", programId)
        .eq("athlete_id", user.id)
        .maybeSingle();

      if (assignmentError) throw assignmentError;

      if (!assignment) {
        setProgram(null);
        setWorkoutDays([]);
        setErrorMessage(
          "This program isn't assigned to you, or your connection is no longer active.",
        );
        return;
      }

      const { data: programData, error: programError } = await supabase
        .from("workout_programs")
        .select("id, name, description, duration_weeks")
        .eq("id", programId)
        .maybeSingle();

      if (programError) throw programError;

      if (!programData) {
        setProgram(null);
        setWorkoutDays([]);
        setErrorMessage("Unable to find this program.");
        return;
      }

      const { data: days, error: daysError } = await supabase
        .from("workout_days")
        .select("id, week_number, day_number, title, notes")
        .eq("program_id", programId)
        .order("week_number", { ascending: true })
        .order("day_number", { ascending: true });

      if (daysError) throw daysError;

      setProgram(programData);
      setWorkoutDays(days ?? []);
    } catch (error) {
      console.error("Load athlete program error:", error);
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
          <Text style={styles.actionText}>BACK TO MY PROGRAMS</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO MY PROGRAMS</Text>
      </Pressable>

      <Text style={styles.title}>{program.name}</Text>

      <Text style={styles.subtitle}>
        {program.duration_weeks}{" "}
        {program.duration_weeks === 1 ? "WEEK" : "WEEKS"}
      </Text>

      {!!program.description && (
        <Text style={styles.description}>{program.description}</Text>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          WORKOUT DAYS ({workoutDays.length})
        </Text>

        <Pressable onPress={loadProgram}>
          <Text style={styles.refreshText}>REFRESH</Text>
        </Pressable>
      </View>

      {workoutDays.length === 0 ? (
        <Text style={styles.emptyText}>
          Your coach hasn't added workout days yet.
        </Text>
      ) : (
        workoutDays.map((day) => (
          <Pressable
            key={day.id}
            style={styles.dayCard}
            onPress={() =>
              router.push({
                pathname: "/athlete/programs/workout/[workoutDayId]",
                params: { workoutDayId: day.id },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Open ${day.title}`}
          >
            <Text style={styles.dayLabel}>
              WEEK {day.week_number} · DAY {day.day_number}
            </Text>

            <Text style={styles.dayTitle}>{day.title}</Text>

            {!!day.notes && <Text style={styles.dayNotes}>{day.notes}</Text>}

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
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingText: {
    color: "#41e6b4",
    marginTop: 12,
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
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 36,
    marginBottom: 16,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
    flexShrink: 1,
  },
  refreshText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
    marginLeft: 12,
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
});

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

import CompletedSetHistory from "../../components/CompletedSetHistory";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase";
type Completion = {
  id: string;
  workout_day_id: string;
  completed_at: string;
  notes: string | null;
  session_id: string | null;
  program_name_snapshot: string;
  workout_title_snapshot: string;
  week_number_snapshot: number;
  day_number_snapshot: number;
};

type WorkoutDay = {
  id: string;
  title: string;
  week_number: number;
  day_number: number;
};

export default function CoachAthleteHistory() {
  const router = useRouter();

  const { athleteId } = useLocalSearchParams<{
    athleteId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [athleteName, setAthleteName] = useState("");
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadHistory = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !athleteId) {
      setAthleteName("");
      setCompletions([]);
      setWorkoutDays([]);
      setErrorMessage("Unable to access this athlete.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // Verify the coach has an active relationship with the athlete.
      const { data: relationship, error: relationshipError } = await supabase
        .from("coach_athletes")
        .select("athlete_id")
        .eq("coach_id", user.id)
        .eq("athlete_id", athleteId)
        .eq("status", "active")
        .maybeSingle();

      if (relationshipError) throw relationshipError;

      if (!relationship) {
        setAthleteName("");
        setCompletions([]);
        setWorkoutDays([]);
        setErrorMessage(
          "You don't have an active connection with this athlete.",
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", athleteId)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profile) {
        throw new Error("Athlete profile could not be loaded.");
      }

      // Find programs this coach assigned to the athlete.
      const { data: assignments, error: assignmentError } = await supabase
        .from("program_assignments")
        .select("id")
        .eq("coach_id", user.id)
        .eq("athlete_id", athleteId);

      if (assignmentError) throw assignmentError;

      const assignmentIds = (assignments ?? []).map(
        (assignment) => assignment.id,
      );

      setAthleteName(profile.full_name || "Unnamed Athlete");

      if (assignmentIds.length === 0) {
        setCompletions([]);
        setWorkoutDays([]);
        return;
      }

      const { data: completionData, error: completionError } = await supabase
        .from("workout_completions")
        .select(
          "id, workout_day_id, completed_at, notes, session_id, program_name_snapshot, workout_title_snapshot, week_number_snapshot, day_number_snapshot",
        )
        .eq("athlete_id", athleteId)
        .in("assignment_id", assignmentIds)
        .order("completed_at", { ascending: false })
        .limit(50);

      if (completionError) throw completionError;

      const completionRows = completionData ?? [];

      const dayIds = [
        ...new Set(
          completionRows.map((completion) => completion.workout_day_id),
        ),
      ];

      let dayRows: WorkoutDay[] = [];

      if (dayIds.length > 0) {
        const { data: days, error: daysError } = await supabase
          .from("workout_days")
          .select("id, title, week_number, day_number")
          .eq("coach_id", user.id)
          .in("id", dayIds);

        if (daysError) throw daysError;

        dayRows = days ?? [];
      }

      setCompletions(completionRows);
      setWorkoutDays(dayRows);
    } catch (error) {
      console.error("Load athlete history error:", error);

      setAthleteName("");
      setCompletions([]);
      setWorkoutDays([]);
      setErrorMessage("Unable to load workout history.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, athleteId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory]),
  );

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading history...</Text>
      </View>
    );
  }

  if (errorMessage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{errorMessage}</Text>

        <Pressable onPress={loadHistory}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>BACK TO ATHLETE</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO ATHLETE</Text>
      </Pressable>

      <Text style={styles.title}>WORKOUT HISTORY</Text>
      <Text style={styles.subtitle}>{athleteName}</Text>

      <Pressable onPress={loadHistory}>
        <Text style={styles.refreshText}>REFRESH</Text>
      </Pressable>

      {completions.length === 0 ? (
        <Text style={styles.emptyText}>
          No workout completions recorded yet.
        </Text>
      ) : (
        completions.map((completion) => {
          const day = workoutDays.find(
            (item) => item.id === completion.workout_day_id,
          );

          return (
            <View key={completion.id} style={styles.historyCard}>
              <Text style={styles.dayLabel}>
                {completion.program_name_snapshot}
              </Text>

              <Text style={styles.dayLabel}>
                WEEK {completion.week_number_snapshot} · DAY{" "}
                {completion.day_number_snapshot}
              </Text>

              <Text style={styles.workoutTitle}>
                {completion.workout_title_snapshot}
              </Text>
              <Text style={styles.date}>
                {new Date(completion.completed_at).toLocaleString()}
              </Text>

              <Text style={styles.notesLabel}>ATHLETE'S NOTES</Text>

              <Text style={styles.notes}>
                {completion.notes || "No notes for this completion."}
              </Text>
              {completion.session_id && (
                <CompletedSetHistory sessionId={completion.session_id} />
              )}
            </View>
          );
        })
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
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 10,
  },
  refreshText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 24,
    marginBottom: 16,
  },
  emptyText: {
    color: "#999999",
    textAlign: "center",
    marginTop: 24,
  },
  historyCard: {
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
  workoutTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "bold",
    marginTop: 8,
  },
  date: {
    color: "#aab7b1",
    fontSize: 13,
    marginTop: 8,
  },
  notesLabel: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 16,
  },
  notes: {
    color: "#ffffff",
    fontSize: 14,
    marginTop: 6,
  },
});

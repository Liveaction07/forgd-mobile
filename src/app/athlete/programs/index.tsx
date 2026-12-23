import { useFocusEffect, useRouter } from "expo-router";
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

export default function AthleteProgramsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadPrograms = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id) {
      setPrograms([]);
      setErrorMessage("Please sign in to view your programs.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // Find assignments belonging to this athlete.
      const { data: assignments, error: assignmentError } = await supabase
        .from("program_assignments")
        .select("program_id")
        .eq("athlete_id", user.id);

      if (assignmentError) throw assignmentError;

      const programIds = (assignments ?? []).map(
        (assignment) => assignment.program_id,
      );

      if (programIds.length === 0) {
        setPrograms([]);
        return;
      }

      // Retrieve the assigned programs.
      // Supabase RLS enforces access to the rows.
      const { data: programData, error: programError } = await supabase
        .from("workout_programs")
        .select("id, name, description, duration_weeks")
        .in("id", programIds)
        .order("created_at", { ascending: false });

      if (programError) throw programError;

      if ((programData ?? []).length !== programIds.length) {
        throw new Error("One or more assigned programs could not be loaded.");
      }

      setPrograms(programData ?? []);
    } catch (error) {
      console.error("Load athlete programs error:", error);
      setPrograms([]);
      setErrorMessage("Unable to load your programs.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadPrograms();
    }, [loadPrograms]),
  );

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading programs...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO DASHBOARD</Text>
      </Pressable>

      <Text style={styles.title}>MY PROGRAMS</Text>

      <Text style={styles.subtitle}>
        Programs assigned to you by your coach.
      </Text>

      <Pressable onPress={loadPrograms}>
        <Text style={styles.refreshText}>REFRESH</Text>
      </Pressable>

      {errorMessage ? (
        <Text style={styles.errorText}>{errorMessage}</Text>
      ) : programs.length === 0 ? (
        <Text style={styles.emptyText}>
          No programs have been assigned to you yet.
        </Text>
      ) : (
        programs.map((program) => (
          <Pressable
            key={program.id}
            style={styles.programCard}
            onPress={() =>
              router.push({
                pathname: "/athlete/programs/[programId]",
                params: { programId: program.id },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Open ${program.name}`}
          >
            <Text style={styles.programName}>{program.name}</Text>

            <Text style={styles.programDuration}>
              {program.duration_weeks}{" "}
              {program.duration_weeks === 1 ? "WEEK" : "WEEKS"}
            </Text>

            {!!program.description && (
              <Text style={styles.programDescription}>
                {program.description}
              </Text>
            )}

            <Text style={styles.comingSoon}>TAP TO VIEW WORKOUT DAYS →</Text>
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
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 10,
  },
  refreshText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 24,
    marginBottom: 16,
  },
  programCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginBottom: 12,
  },
  programName: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "bold",
  },
  programDuration: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 8,
  },
  programDescription: {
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
    marginTop: 24,
  },
});

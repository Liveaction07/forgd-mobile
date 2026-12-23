import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useAuth } from "../../../../contexts/AuthContext";
import { supabase } from "../../../../lib/supabase";

type Athlete = {
  id: string;
  full_name: string | null;
};

type Program = {
  id: string;
  name: string;
};

export default function AssignProgramScreen() {
  const router = useRouter();

  const { programId } = useLocalSearchParams<{
    programId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [program, setProgram] = useState<Program | null>(null);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [assignedIds, setAssignedIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const loadScreen = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !programId) {
      setProgram(null);
      setAthletes([]);
      setAssignedIds([]);
      setErrorMessage("Unable to access this program.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // Verify the program belongs to the signed-in coach.
      const { data: programData, error: programError } = await supabase
        .from("workout_programs")
        .select("id, name")
        .eq("id", programId)
        .eq("coach_id", user.id)
        .maybeSingle();

      if (programError) throw programError;

      if (!programData) {
        setProgram(null);
        setAthletes([]);
        setAssignedIds([]);
        setErrorMessage("Program not found or you don't have access to it.");
        return;
      }

      // Find athletes with an active connection to this coach.
      const { data: connections, error: connectionError } = await supabase
        .from("coach_athletes")
        .select("athlete_id")
        .eq("coach_id", user.id)
        .eq("status", "active");

      if (connectionError) throw connectionError;

      const athleteIds = (connections ?? []).map(
        (connection) => connection.athlete_id,
      );

      let athleteProfiles: Athlete[] = [];

      if (athleteIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", athleteIds);

        if (profilesError) throw profilesError;

        athleteProfiles = profiles ?? [];
      }

      // Find athletes who already have this program.
      const { data: assignments, error: assignmentError } = await supabase
        .from("program_assignments")
        .select("athlete_id")
        .eq("coach_id", user.id)
        .eq("program_id", programId);

      if (assignmentError) throw assignmentError;

      setProgram(programData);
      setAthletes(athleteProfiles);
      setAssignedIds(
        (assignments ?? []).map((assignment) => assignment.athlete_id),
      );
    } catch (error) {
      console.error("Load assignment screen error:", error);

      setProgram(null);
      setAthletes([]);
      setAssignedIds([]);
      setErrorMessage("Unable to load athletes for this program.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, programId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadScreen();
    }, [loadScreen]),
  );

  async function handleAssign(athlete: Athlete) {
    if (!user?.id || !program || assigningId) return;

    setAssigningId(athlete.id);

    try {
      const { error } = await supabase.from("program_assignments").insert({
        coach_id: user.id,
        program_id: program.id,
        athlete_id: athlete.id,
      });

      if (error) {
        if (error.code === "23505") {
          Alert.alert(
            "Already Assigned",
            "This athlete already has this program.",
          );
          await loadScreen();
          return;
        }

        throw error;
      }

      setAssignedIds((current) => [...current, athlete.id]);

      Alert.alert(
        "Program Assigned",
        `${program.name} has been assigned to ${
          athlete.full_name || "your athlete"
        }.`,
      );
    } catch (error) {
      console.error("Assign program error:", error);

      Alert.alert(
        "Unable to Assign",
        "Please check your connection and try again.",
      );
    } finally {
      setAssigningId(null);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading athletes...</Text>
      </View>
    );
  }

  if (errorMessage || !program) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {errorMessage || "Program not found."}
        </Text>

        <Pressable onPress={loadScreen}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>BACK TO PROGRAM</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO PROGRAM</Text>
      </Pressable>

      <Text style={styles.title}>ASSIGN PROGRAM</Text>

      <Text style={styles.subtitle}>{program.name}</Text>

      <Text style={styles.description}>
        Choose a connected athlete to receive this program.
      </Text>

      <Text style={styles.sectionTitle}>MY ATHLETES ({athletes.length})</Text>

      {athletes.length === 0 ? (
        <Text style={styles.emptyText}>
          You don’t have any connected athletes yet.
        </Text>
      ) : (
        athletes.map((athlete) => {
          const isAssigned = assignedIds.includes(athlete.id);
          const isAssigning = assigningId === athlete.id;

          return (
            <View key={athlete.id} style={styles.athleteCard}>
              <View style={styles.athleteInfo}>
                <Text style={styles.athleteName}>
                  {athlete.full_name || "Unnamed Athlete"}
                </Text>

                <Text style={styles.athleteStatus}>
                  {isAssigned ? "PROGRAM ASSIGNED" : "ACTIVE ATHLETE"}
                </Text>
              </View>

              <Pressable
                style={[
                  styles.assignButton,
                  (isAssigned || assigningId !== null) && styles.disabledButton,
                ]}
                onPress={() => handleAssign(athlete)}
                disabled={isAssigned || assigningId !== null}
                accessibilityRole="button"
                accessibilityLabel={`Assign program to ${
                  athlete.full_name || "athlete"
                }`}
              >
                {isAssigning ? (
                  <ActivityIndicator color="#080b0b" />
                ) : (
                  <Text style={styles.assignButtonText}>
                    {isAssigned ? "ASSIGNED" : "ASSIGN"}
                  </Text>
                )}
              </Pressable>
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
    marginTop: 12,
  },
  description: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 12,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 36,
    marginBottom: 16,
  },
  emptyText: {
    color: "#999999",
    textAlign: "center",
    marginTop: 24,
  },
  athleteCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  athleteInfo: {
    flex: 1,
    marginRight: 12,
  },
  athleteName: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
  athleteStatus: {
    color: "#41e6b4",
    fontSize: 12,
    marginTop: 6,
  },
  assignButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    minWidth: 90,
  },
  assignButtonText: {
    color: "#080b0b",
    fontSize: 12,
    fontWeight: "bold",
  },
  disabledButton: {
    opacity: 0.5,
  },
});

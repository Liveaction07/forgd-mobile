import { useFocusEffect, useRouter } from "expo-router";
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

import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";

import * as Clipboard from "expo-clipboard";
type Athlete = {
  id: string;
  full_name: string | null;
  status: string;
};

export default function CoachDashboard() {
  const router = useRouter();
  const { loading, user, signOut } = useAuth();

  // NEW: Athlete roster state
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [loadingAthletes, setLoadingAthletes] = useState(true);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [generatedInviteCode, setGeneratedInviteCode] = useState<string | null>(
    null,
  );
  // NEW: Retrieve active athletes for this coach
  const fetchAthletes = useCallback(async () => {
    if (!user?.id) {
      setAthletes([]);
      setLoadingAthletes(false);
      return;
    }

    setLoadingAthletes(true);
    setRosterError(null);

    try {
      // Step A: Retrieve active relationships
      const { data: connections, error: connectionsError } = await supabase
        .from("coach_athletes")
        .select("athlete_id, status")
        .eq("coach_id", user.id)
        .eq("status", "active");

      if (connectionsError) throw connectionsError;

      if (!connections || connections.length === 0) {
        setAthletes([]);
        return;
      }

      // Step B: Retrieve associated athlete profiles
      const athleteIds = connections.map((connection) => connection.athlete_id);

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", athleteIds);

      if (profilesError) throw profilesError;

      // Step C: Build the roster
      const roster: Athlete[] = connections.map((connection) => {
        const profile = profiles?.find((p) => p.id === connection.athlete_id);

        return {
          id: connection.athlete_id,
          full_name: profile?.full_name ?? null,
          status: connection.status,
        };
      });

      setAthletes(roster);
    } catch (error) {
      console.error("Error fetching athletes:", error);
      setRosterError("Unable to load your athletes.");
      setAthletes([]);
    } finally {
      setLoadingAthletes(false);
    }
  }, [user?.id]);

  // NEW: Refresh whenever dashboard becomes active
  useFocusEffect(
    useCallback(() => {
      fetchAthletes();
    }, [fetchAthletes]),
  );

  // Existing logout functionality
  async function handleLogout() {
    try {
      await signOut();
      setGeneratedInviteCode(null);
      router.replace("/login");
    } catch (error) {
      Alert.alert("Logout Failed", "Unable to sign out. Please try again.");
    }
  }

  // Existing invitation functionality
  async function handleInviteAthlete() {
    if (creatingInvite) return;

    setCreatingInvite(true);

    try {
      const { data, error } = await supabase.rpc("create_coach_invitation");

      if (error) throw error;

      if (typeof data !== "string" || !data) {
        throw new Error("Invitation code was not returned.");
      }

      setGeneratedInviteCode(data);
    } catch (error) {
      console.error("Invitation error:", error);

      Alert.alert(
        "Invitation Failed",
        "Unable to generate an invitation code.",
      );
    } finally {
      setCreatingInvite(false);
    }
  }
  async function handleCopyInviteCode() {
    if (!generatedInviteCode) return;

    try {
      const copied = await Clipboard.setStringAsync(generatedInviteCode);

      if (!copied) {
        throw new Error("Clipboard did not accept the code.");
      }

      Alert.alert("Code Copied", "The invitation code has been copied.");
    } catch (error) {
      console.error("Copy invitation error:", error);

      Alert.alert("Unable to Copy", "Please try copying the code again.");
    }
  }
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color="#41e6b4" size="large" />
        <Text style={styles.subtitle}>Loading your account...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>WELCOME TO FORGD</Text>

      <Text style={styles.subtitle}>COACH DASHBOARD</Text>

      <Text style={styles.email}>
        Signed in as: {user?.email ?? "No active session"}
      </Text>

      {/* ATHLETE ROSTER */}
      <View style={styles.rosterContainer}>
        <View style={styles.rosterHeader}>
          <Text style={styles.rosterTitle}>
            MY ATHLETES ({athletes.length})
          </Text>

          <Pressable onPress={fetchAthletes} disabled={loadingAthletes}>
            <Text style={styles.refreshText}>REFRESH</Text>
          </Pressable>
        </View>

        {loadingAthletes ? (
          <ActivityIndicator color="#41e6b4" style={styles.rosterLoader} />
        ) : rosterError ? (
          <Text style={styles.errorText}>{rosterError}</Text>
        ) : athletes.length === 0 ? (
          <Text style={styles.emptyText}>No athletes connected yet.</Text>
        ) : (
          athletes.map((athlete) => (
            <Pressable
              key={athlete.id}
              style={styles.athleteCard}
              onPress={() =>
                router.push({
                  pathname: "/coach-athlete/[athleteId]",
                  params: {
                    athleteId: athlete.id,
                  },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`View ${
                athlete.full_name || "athlete"
              } profile`}
            >
              <View style={styles.athleteAvatar}>
                <Text style={styles.avatarText}>
                  {(athlete.full_name || "A").charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.athleteInfo}>
                <Text style={styles.athleteName}>
                  {athlete.full_name || "Unnamed Athlete"}
                </Text>

                <Text style={styles.athleteStatus}>
                  {athlete.status.toUpperCase()}
                </Text>
              </View>

              <Text style={styles.athleteArrow}>›</Text>
            </Pressable>
          ))
        )}
      </View>

      {/* EXERCISE LIBRARY BUTTON */}
      <Pressable
        style={styles.libraryButton}
        onPress={() => router.push("/coach/exercises")}
        accessibilityRole="button"
        accessibilityLabel="Open Exercise Library"
      >
        <Text style={styles.libraryButtonText}>EXERCISE LIBRARY</Text>
      </Pressable>

      {/* WORKOUT PROGRAMS BUTTON */}
      <Pressable
        style={styles.libraryButton}
        onPress={() => router.push("./coach/programs")}
        accessibilityRole="button"
        accessibilityLabel="Open Workout Programs"
      >
        <Text style={styles.libraryButtonText}>WORKOUT PROGRAMS</Text>
      </Pressable>

      {/* EXISTING INVITE ATHLETE BUTTON */}
      <Pressable
        style={[styles.inviteButton, creatingInvite && styles.disabledButton]}
        disabled={creatingInvite}
        onPress={handleInviteAthlete}
      >
        {creatingInvite ? (
          <ActivityIndicator color="#080b0b" />
        ) : (
          <Text style={styles.inviteButtonText}>+ INVITE ATHLETE</Text>
        )}
      </Pressable>
      {/* GENERATED INVITATION */}
      {generatedInviteCode && (
        <View style={styles.inviteCard}>
          <Text style={styles.inviteCardTitle}>ATHLETE INVITATION</Text>

          <Text style={styles.inviteCardDescription}>
            Copy this code and share it with your athlete.
          </Text>

          <Text selectable style={styles.inviteCode}>
            {generatedInviteCode}
          </Text>

          <Pressable
            style={styles.copyInviteButton}
            onPress={handleCopyInviteCode}
            accessibilityRole="button"
            accessibilityLabel="Copy invitation code"
          >
            <Text style={styles.copyInviteButtonText}>COPY CODE</Text>
          </Pressable>
        </View>
      )}
      {/* EXISTING LOGOUT BUTTON */}
      <Pressable style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutButtonText}>SIGN OUT</Text>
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
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    paddingVertical: 60,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: "#080b0b",
    justifyContent: "center",
    alignItems: "center",
  },

  title: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
  },

  subtitle: {
    color: "#41e6b4",
    fontSize: 18,
    marginTop: 12,
    textAlign: "center",
  },

  email: {
    color: "#ffffff",
    fontSize: 14,
    marginTop: 20,
    textAlign: "center",
  },

  rosterContainer: {
    width: "100%",
    marginTop: 40,
  },

  rosterHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },

  rosterTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
  },

  refreshText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
  },

  rosterLoader: {
    marginVertical: 24,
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

  athleteAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#244339",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },

  avatarText: {
    color: "#41e6b4",
    fontSize: 18,
    fontWeight: "bold",
  },

  athleteInfo: {
    flex: 1,
  },

  athleteName: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },

  athleteStatus: {
    color: "#41e6b4",
    fontSize: 12,
    marginTop: 5,
  },

  emptyText: {
    color: "#999999",
    fontSize: 14,
    textAlign: "center",
    marginVertical: 24,
  },

  errorText: {
    color: "#ff7777",
    fontSize: 14,
    textAlign: "center",
    marginVertical: 24,
  },

  libraryButton: {
    backgroundColor: "#111717",
    borderWidth: 2,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 24,
    alignItems: "center",
    width: "100%",
  },

  libraryButtonText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  inviteButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 24,
    alignItems: "center",
    width: "100%",
  },

  inviteButtonText: {
    color: "#080b0b",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  disabledButton: {
    opacity: 0.6,
  },

  logoutButton: {
    marginTop: 24,
    borderWidth: 2,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    alignItems: "center",
    width: "100%",
  },

  logoutButtonText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  athleteArrow: {
    color: "#41e6b4",
    fontSize: 28,
    fontWeight: "bold",
    marginLeft: 12,
  },
  inviteCard: {
    width: "100%",
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginTop: 16,
  },

  inviteCardTitle: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "bold",
  },

  inviteCardDescription: {
    color: "#aab7b1",
    fontSize: 13,
    marginTop: 8,
  },

  inviteCode: {
    color: "#41e6b4",
    fontSize: 16,
    marginTop: 16,
  },

  copyInviteButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    padding: 14,
    alignItems: "center",
    marginTop: 16,
  },

  copyInviteButtonText: {
    color: "#41e6b4",
    fontWeight: "bold",
  },
});

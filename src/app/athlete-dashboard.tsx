import { useFocusEffect, useRouter } from "expo-router";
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

import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";
type ConnectedCoach = {
  coach_id: string;
  full_name: string | null;
};

export default function AthleteDashboard() {
  const router = useRouter();

  const { loading, user, signOut } = useAuth();

  // State for coach invitation
  const [inviteCode, setInviteCode] = useState("");
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState("");
  const [coaches, setCoaches] = useState<ConnectedCoach[]>([]);
  const [loadingCoaches, setLoadingCoaches] = useState(true);
  const [coachesError, setCoachesError] = useState("");

  console.log("Auth loading:", loading);
  console.log("Auth user:", user?.email);

  const loadCoaches = useCallback(async () => {
    if (loading) return;

    if (!user?.id) {
      setCoaches([]);
      setCoachesError("");
      setLoadingCoaches(false);
      return;
    }

    setLoadingCoaches(true);
    setCoachesError("");

    try {
      const { data, error } = await supabase.rpc("get_my_coaches");

      if (error) throw error;

      setCoaches(data ?? []);
    } catch (error) {
      console.error("Load coaches error:", error);
      setCoaches([]);
      setCoachesError("Unable to load your coaches.");
    } finally {
      setLoadingCoaches(false);
    }
  }, [loading, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadCoaches();
    }, [loadCoaches]),
  );
  const openCoachChat = async (coachId: string) => {
    if (!user?.id) {
      Alert.alert("Unable to Open Chat", "Please sign in again.");
      return;
    }

    try {
      const { data: relationship, error } = await supabase
        .from("coach_athletes")
        .select("id")
        .eq("athlete_id", user.id)
        .eq("coach_id", coachId)
        .eq("status", "active")
        .maybeSingle();

      if (error) throw error;

      if (!relationship) {
        Alert.alert(
          "Unable to Open Chat",
          "Your active connection with this coach could not be found.",
        );
        return;
      }

      router.push({
        pathname: "/chat/[relationshipId]",
        params: {
          relationshipId: relationship.id,
          otherPersonName:
            coaches.find((coach) => coach.coach_id === coachId)?.full_name ||
            "Coach",
        },
      });
    } catch (error) {
      console.error("Open coach chat error:", error);

      Alert.alert("Unable to Open Chat", "Please try again.");
    }
  };
  // Existing logout functionality
  async function handleLogout() {
    try {
      await signOut();
      router.replace("/login");
    } catch (error) {
      Alert.alert("Logout Failed", "Unable to sign out. Please try again.");
    }
  }

  // NEW: Redeem coach invitation
  async function handleJoinCoach() {
    const code = inviteCode.trim().toLowerCase();

    if (!code) {
      Alert.alert("Missing Code", "Please enter your coach's invitation code.");
      return;
    }

    if (!user || joining) return;

    setJoining(true);
    setMessage("");

    try {
      const { error } = await supabase.rpc("redeem_coach_invitation", {
        p_invite_code: code,
      });

      if (error) throw error;

      setMessage("Successfully connected to your coach!");
      setInviteCode("");
      setShowInviteInput(false);
      await loadCoaches();

      Alert.alert("Success!", "You have successfully joined your coach.");
    } catch (error) {
      console.error("Join coach error:", error);

      Alert.alert(
        "Unable to Join Coach",
        "The code may be invalid, expired, or already used.",
      );
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.subtitle}>Loading your account...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Text style={styles.title}>WELCOME TO FORGD</Text>

      <Text style={styles.subtitle}>ATHLETE DASHBOARD</Text>

      <Text style={styles.email}>
        Signed in as: {user?.email ?? "No active session"}
      </Text>

      {/* FITNESS PROFILE BUTTON */}
      <Pressable
        style={styles.profileButton}
        onPress={() => router.push("/athlete-onboarding")}
      >
        <Text style={styles.profileButtonText}>MY FITNESS PROFILE</Text>
      </Pressable>

      {/* MY PROGRAMS BUTTON */}
      <Pressable
        style={styles.profileButton}
        onPress={() => router.push("/athlete/programs")}
        accessibilityRole="button"
        accessibilityLabel="Open my programs"
      >
        <Text style={styles.profileButtonText}>MY PROGRAMS</Text>
      </Pressable>
      {/* CONNECTED COACHES */}
      <View style={styles.coachesContainer}>
        <Text style={styles.coachesTitle}>MY COACHES</Text>

        {loadingCoaches ? (
          <ActivityIndicator color="#41e6b4" />
        ) : coachesError ? (
          <View>
            <Text style={styles.coachesError}>{coachesError}</Text>

            <Pressable onPress={loadCoaches}>
              <Text style={styles.retryText}>TRY AGAIN</Text>
            </Pressable>
          </View>
        ) : coaches.length === 0 ? (
          <Text style={styles.coachesEmpty}>
            You aren't connected to a coach yet.
          </Text>
        ) : (
          coaches.map((coach) => (
            <View key={coach.coach_id} style={styles.coachCard}>
              <Text style={styles.coachName}>
                {coach.full_name || "Unnamed Coach"}
              </Text>

              <Text style={styles.coachStatus}>CONNECTED</Text>

              <Pressable
                onPress={() => openCoachChat(coach.coach_id)}
                accessibilityRole="button"
                accessibilityLabel={`Message ${coach.full_name || "coach"}`}
              >
                <Text style={styles.retryText}>MESSAGE COACH</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* NEW: Join Coach button */}
      <Pressable
        style={styles.joinButton}
        disabled={joining}
        onPress={() => {
          setShowInviteInput(!showInviteInput);
          setMessage("");
        }}
      >
        <Text style={styles.joinButtonText}>
          {!loadingCoaches && !coachesError && coaches.length > 0
            ? "+ JOIN ANOTHER COACH"
            : "+ JOIN COACH"}
        </Text>
      </Pressable>

      {/* NEW: Invitation code input */}
      {showInviteInput && (
        <View style={styles.inviteContainer}>
          <Text style={styles.inputLabel}>ENTER INVITATION CODE</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter code"
            placeholderTextColor="#777"
            value={inviteCode}
            onChangeText={setInviteCode}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!joining}
          />

          <Pressable
            style={[styles.submitButton, joining && styles.disabledButton]}
            onPress={handleJoinCoach}
            disabled={joining}
          >
            {joining ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.submitButtonText}>CONNECT TO COACH</Text>
            )}
          </Pressable>
        </View>
      )}

      {!!message && <Text style={styles.successText}>{message}</Text>}

      {/* Existing logout button */}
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
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 60,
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

  profileButton: {
    backgroundColor: "#111717",
    borderWidth: 2,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 32,
    alignItems: "center",
  },

  profileButtonText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  joinButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 32,
    alignItems: "center",
  },

  joinButtonText: {
    color: "#080b0b",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  inviteContainer: {
    width: "100%",
    marginTop: 24,
    alignItems: "center",
  },

  inputLabel: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 12,
  },

  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    backgroundColor: "#111717",
    color: "#ffffff",
    padding: 16,
    fontSize: 16,
  },

  submitButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 24,
    marginTop: 16,
    width: "100%",
    alignItems: "center",
  },

  submitButtonText: {
    color: "#080b0b",
    fontSize: 14,
    fontWeight: "bold",
  },

  disabledButton: {
    opacity: 0.5,
  },

  successText: {
    color: "#41e6b4",
    fontSize: 14,
    marginTop: 20,
    textAlign: "center",
  },

  logoutButton: {
    marginTop: 32,
    borderWidth: 2,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    alignItems: "center",
  },

  logoutButtonText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  coachesContainer: {
    width: "100%",
    marginTop: 32,
  },

  coachesTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 14,
  },

  coachCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
  },

  coachName: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },

  coachStatus: {
    color: "#41e6b4",
    fontSize: 12,
    marginTop: 6,
  },

  coachesEmpty: {
    color: "#999999",
    fontSize: 14,
  },

  coachesError: {
    color: "#ff7777",
    fontSize: 14,
  },

  retryText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 10,
  },
});

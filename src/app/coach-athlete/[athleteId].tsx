import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase";

type AthleteProfile = {
  id: string;
  relationship_id: string;
  full_name: string | null;
  status: string;
  primary_goal: string | null;
  experience_level: string | null;
  training_days_per_week: number | null;
  preferred_training_style: string | null;
  additional_notes: string | null;
};

export default function CoachAthleteProfile() {
  const router = useRouter();
  const { athleteId } = useLocalSearchParams<{
    athleteId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [athlete, setAthlete] = useState<AthleteProfile | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (authLoading) return;

    let active = true;

    async function loadAthlete() {
      setLoading(true);
      setAthlete(null);
      setErrorMessage("");

      if (!user?.id || !athleteId) {
        if (active) {
          setErrorMessage("Unable to access athlete.");
          setLoading(false);
        }
        return;
      }

      try {
        // Verify the coach has an active connection
        const { data: relationship, error: relationshipError } = await supabase
          .from("coach_athletes")
          .select("id,athlete_id, status")
          .eq("coach_id", user.id)
          .eq("athlete_id", athleteId)
          .eq("status", "active")
          .maybeSingle();

        if (relationshipError) throw relationshipError;

        if (!relationship) {
          throw new Error(
            "You do not have an active connection with this athlete.",
          );
        }

        // Get the connected athlete's profile
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("id", athleteId)
          .single();

        if (profileError) throw profileError;

        if (profileError) throw profileError;

        // Retrieve the athlete's saved fitness details
        const { data: details, error: detailsError } = await supabase
          .from("athlete_details")
          .select(
            "primary_goal, experience_level, training_days_per_week, preferred_training_style, additional_notes",
          )
          .eq("athlete_id", athleteId)
          .maybeSingle();

        if (detailsError) throw detailsError;

        // Combine account information and fitness details
        if (active) {
          setAthlete({
            id: profile.id,
            relationship_id: relationship.id,
            full_name: profile.full_name,
            status: relationship.status,

            primary_goal: details?.primary_goal ?? null,
            experience_level: details?.experience_level ?? null,
            training_days_per_week: details?.training_days_per_week ?? null,
            preferred_training_style: details?.preferred_training_style ?? null,
            additional_notes: details?.additional_notes ?? null,
          });
        }
      } catch (error) {
        console.error("Athlete profile error:", error);

        if (active) {
          setErrorMessage(
            "Unable to load this athlete. Check your connection or permissions.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAthlete();

    return () => {
      active = false;
    };
  }, [athleteId, user?.id, authLoading]);

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.subtitle}>Loading athlete...</Text>
      </View>
    );
  }

  if (errorMessage || !athlete) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {errorMessage || "Athlete not found."}
        </Text>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>BACK TO DASHBOARD</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()} style={styles.backButton}>
        <Text style={styles.backText}>← BACK TO ATHLETES</Text>
      </Pressable>

      <Text style={styles.title}>ATHLETE PROFILE</Text>

      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(athlete.full_name || "A").charAt(0).toUpperCase()}
          </Text>
        </View>

        <Text style={styles.name}>
          {athlete.full_name || "Unnamed Athlete"}
        </Text>

        <Text style={styles.status}>{athlete.status.toUpperCase()}</Text>
      </View>
      <Pressable
        style={[styles.featureCard, { marginTop: 20 }]}
        onPress={() =>
          router.push({
            pathname: "/chat/[relationshipId]",
            params: {
              relationshipId: athlete.relationship_id,
              otherPersonName: athlete.full_name || "Athlete",
            },
          })
        }
        accessibilityRole="button"
        accessibilityLabel={`Message ${athlete.full_name || "athlete"}`}
      >
        <Text style={styles.featureTitle}>MESSAGE ATHLETE</Text>

        <Text style={styles.featureSubtitle}>Open your conversation →</Text>
      </Pressable>
      <Text style={styles.sectionTitle}>ATHLETE INFORMATION</Text>

      <View style={styles.infoCard}>
        {/* PRIMARY GOAL */}
        <Text style={styles.label}>Primary Goal</Text>
        <Text style={styles.value}>
          {athlete.primary_goal
            ? athlete.primary_goal
                .replace(/_/g, " ")
                .replace(/\b\w/g, (letter) => letter.toUpperCase())
            : "Not set"}
        </Text>

        {/* EXPERIENCE LEVEL */}
        <Text style={styles.label}>Experience Level</Text>
        <Text style={styles.value}>
          {athlete.experience_level
            ? athlete.experience_level.charAt(0).toUpperCase() +
              athlete.experience_level.slice(1)
            : "Not set"}
        </Text>

        {/* TRAINING DAYS */}
        <Text style={styles.label}>Training Days per Week</Text>
        <Text style={styles.value}>
          {athlete.training_days_per_week ?? "Not set"}
        </Text>

        {/* TRAINING STYLE */}
        <Text style={styles.label}>Preferred Training Style</Text>
        <Text style={styles.value}>
          {athlete.preferred_training_style || "Not set"}
        </Text>

        {/* ADDITIONAL NOTES */}
        <Text style={styles.label}>Additional Notes</Text>
        <Text style={styles.value}>
          {athlete.additional_notes || "No additional notes"}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>TRAINING MANAGEMENT</Text>

      <View style={styles.featureCard}>
        <Text style={styles.featureTitle}>WORKOUT PROGRAMS</Text>
        <Text style={styles.featureSubtitle}>
          Program creation and assignments coming next
        </Text>
      </View>

      <View style={styles.featureCard}>
        <Text style={styles.featureTitle}>MEAL PLANS</Text>
        <Text style={styles.featureSubtitle}>Nutrition plans coming next</Text>
      </View>

      <Pressable
        style={styles.featureCard}
        onPress={() =>
          router.push({
            pathname: "/coach-athlete-history/[athleteId]",
            params: { athleteId: athlete.id },
          })
        }
        accessibilityRole="button"
        accessibilityLabel={`View ${athlete.full_name || "athlete"} workout history`}
      >
        <Text style={styles.featureTitle}>WORKOUT HISTORY</Text>

        <Text style={styles.featureSubtitle}>
          View completed workouts and athlete notes →
        </Text>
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
    padding: 24,
  },
  backButton: {
    marginBottom: 30,
  },
  backText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
  },
  title: {
    color: "#ffffff",
    fontSize: 26,
    fontWeight: "900",
    marginBottom: 28,
  },
  subtitle: {
    color: "#41e6b4",
    marginTop: 16,
  },
  profileCard: {
    backgroundColor: "#111717",
    padding: 28,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#293232",
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#244339",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  avatarText: {
    color: "#41e6b4",
    fontSize: 28,
    fontWeight: "bold",
  },
  name: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "bold",
  },
  status: {
    color: "#41e6b4",
    marginTop: 8,
    fontSize: 13,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 36,
    marginBottom: 16,
  },
  infoCard: {
    backgroundColor: "#111717",
    padding: 20,
    borderRadius: 12,
  },
  label: {
    color: "#999999",
    fontSize: 13,
    marginBottom: 5,
  },
  value: {
    color: "#ffffff",
    fontSize: 16,
    marginBottom: 20,
  },
  featureCard: {
    backgroundColor: "#111717",
    padding: 20,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#293232",
  },
  featureTitle: {
    color: "#41e6b4",
    fontSize: 15,
    fontWeight: "bold",
  },
  featureSubtitle: {
    color: "#999999",
    fontSize: 13,
    marginTop: 8,
  },
  errorText: {
    color: "#ff7777",
    textAlign: "center",
    marginBottom: 24,
  },
});

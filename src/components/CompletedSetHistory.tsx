import { useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { supabase } from "../lib/supabase";

type SetLog = {
  id: string;
  exercise_name_snapshot: string;
  exercise_position_snapshot: number;
  set_number: number;
  reps: number | null;
  weight: number | null;
  weight_unit: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
};

type Props = {
  sessionId: string;
};

export default function CompletedSetHistory({ sessionId }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [sets, setSets] = useState<SetLog[]>([]);

  async function loadSets() {
    setLoading(true);
    setErrorMessage("");

    try {
      const { data, error } = await supabase
        .from("workout_set_logs")
        .select(
          "id, exercise_name_snapshot, exercise_position_snapshot, set_number, reps, weight, weight_unit, distance_meters, duration_seconds",
        )
        .eq("session_id", sessionId)
        .order("exercise_position_snapshot", { ascending: true })
        .order("set_number", { ascending: true });

      if (error) throw error;

      setSets(data ?? []);
    } catch (error) {
      console.error("Load completed sets error:", error);
      setSets([]);
      setErrorMessage("Unable to load the completed sets.");
    } finally {
      setLoading(false);
    }
  }

  function handleToggle() {
    if (expanded) {
      setExpanded(false);
      return;
    }

    setExpanded(true);
    loadSets();
  }

  return (
    <View style={styles.container}>
      <Pressable
        style={styles.toggleButton}
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityLabel={
          expanded ? "Hide completed sets" : "View completed sets"
        }
      >
        <Text style={styles.toggleText}>
          {expanded ? "HIDE SETS" : "VIEW SETS"}
        </Text>
      </Pressable>

      {expanded && (
        <View style={styles.details}>
          {loading ? (
            <ActivityIndicator color="#41e6b4" />
          ) : errorMessage ? (
            <View>
              <Text style={styles.errorText}>{errorMessage}</Text>

              <Pressable onPress={loadSets}>
                <Text style={styles.retryText}>TRY AGAIN</Text>
              </Pressable>
            </View>
          ) : sets.length === 0 ? (
            <Text style={styles.emptyText}>
              No sets were recorded for this session.
            </Text>
          ) : (
            sets.map((set) => (
              <View key={set.id} style={styles.setCard}>
                <Text style={styles.exerciseName}>
                  {set.exercise_name_snapshot} · SET {set.set_number}
                </Text>

                {set.reps !== null && (
                  <Text style={styles.setDetail}>Reps: {set.reps}</Text>
                )}

                {set.weight !== null && (
                  <Text style={styles.setDetail}>
                    Weight: {set.weight} {set.weight_unit}
                  </Text>
                )}

                {set.distance_meters !== null && (
                  <Text style={styles.setDetail}>
                    Distance: {set.distance_meters} m
                  </Text>
                )}

                {set.duration_seconds !== null && (
                  <Text style={styles.setDetail}>
                    Duration: {set.duration_seconds} sec
                  </Text>
                )}
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
  },
  toggleButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
  },
  toggleText: {
    color: "#41e6b4",
    fontWeight: "bold",
  },
  details: {
    marginTop: 14,
  },
  setCard: {
    backgroundColor: "#080b0b",
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  exerciseName: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
  },
  setDetail: {
    color: "#ffffff",
    fontSize: 13,
    marginTop: 5,
  },
  emptyText: {
    color: "#999999",
    fontSize: 13,
  },
  errorText: {
    color: "#ff7777",
    fontSize: 13,
  },
  retryText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 10,
  },
});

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

import { useAuth } from "../../../contexts/AuthContext";
import { supabase } from "../../../lib/supabase";

type WorkoutProgram = {
  id: string;
  name: string;
  description: string | null;
  duration_weeks: number;
};

export default function WorkoutProgramsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("4");

  const fetchPrograms = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id) {
      setPrograms([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const { data, error } = await supabase
        .from("workout_programs")
        .select("id, name, description, duration_weeks")
        .eq("coach_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setPrograms(data ?? []);
    } catch (error) {
      console.error("Load programs error:", error);
      setErrorMessage("Unable to load your programs.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, authLoading]);

  useFocusEffect(
    useCallback(() => {
      fetchPrograms();
    }, [fetchPrograms]),
  );

  async function handleCreateProgram() {
    if (!user?.id || saving) return;

    const programName = name.trim();
    const weeks = Number(duration);

    if (!programName) {
      Alert.alert("Missing Name", "Please enter a program name.");
      return;
    }

    if (
      duration.trim() === "" ||
      !Number.isInteger(weeks) ||
      weeks < 1 ||
      weeks > 52
    ) {
      Alert.alert(
        "Invalid Duration",
        "Enter a whole number between 1 and 52 weeks.",
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.from("workout_programs").insert({
        coach_id: user.id,
        name: programName,
        description: description.trim() || null,
        duration_weeks: weeks,
      });

      if (error) throw error;

      setName("");
      setDescription("");
      setDuration("4");
      setShowForm(false);

      await fetchPrograms();

      Alert.alert("Program Created", "Your program has been saved.");
    } catch (error) {
      console.error("Create program error:", error);

      Alert.alert("Unable to Create Program", "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading programs...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.back()} accessibilityRole="button">
        <Text style={styles.backText}>← BACK TO DASHBOARD</Text>
      </Pressable>

      <Text style={styles.title}>WORKOUT PROGRAMS</Text>
      <Text style={styles.subtitle}>Create programs for your athletes.</Text>

      <Pressable
        style={styles.createButton}
        onPress={() => setShowForm((current) => !current)}
        disabled={saving}
      >
        <Text style={styles.createButtonText}>
          {showForm ? "CANCEL" : "+ CREATE PROGRAM"}
        </Text>
      </Pressable>

      {showForm && (
        <View style={styles.form}>
          <Text style={styles.label}>Program Name *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. HYROX Preparation"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the purpose of this program..."
            placeholderTextColor="#777777"
            multiline
            textAlignVertical="top"
            editable={!saving}
          />

          <Text style={styles.label}>Duration in Weeks *</Text>
          <TextInput
            style={styles.input}
            value={duration}
            onChangeText={setDuration}
            placeholder="e.g. 4"
            placeholderTextColor="#777777"
            keyboardType="number-pad"
            editable={!saving}
          />

          <Pressable
            style={[styles.saveButton, saving && styles.disabled]}
            onPress={handleCreateProgram}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.saveButtonText}>SAVE PROGRAM</Text>
            )}
          </Pressable>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>MY PROGRAMS ({programs.length})</Text>

        <Pressable onPress={fetchPrograms}>
          <Text style={styles.refreshText}>REFRESH</Text>
        </Pressable>
      </View>

      {errorMessage ? (
        <Text style={styles.errorText}>{errorMessage}</Text>
      ) : programs.length === 0 ? (
        <Text style={styles.emptyText}>No programs created yet.</Text>
      ) : (
        programs.map((program) => (
          <Pressable
            key={program.id}
            style={styles.programCard}
            onPress={() =>
              router.push({
                pathname: "/coach/programs/[programId]",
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
    alignItems: "center",
    justifyContent: "center",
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
    marginBottom: 24,
  },
  createButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 9,
    padding: 16,
    alignItems: "center",
  },
  createButtonText: {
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
  },
  refreshText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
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

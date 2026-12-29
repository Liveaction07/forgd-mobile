import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useVideoPlayer, VideoView } from "expo-video";
import { useAuth } from "../../../../contexts/AuthContext";
import { supabase } from "../../../../lib/supabase";

type WorkoutDay = {
  id: string;
  title: string;
  week_number: number;
  day_number: number;
  notes: string | null;
};

type LibraryExercise = {
  id: string;
  name: string;
  is_archived: boolean;
};

type WorkoutExercise = {
  id: string;
  exercise_id: string;
  position: number;
  sets: number | null;
  reps: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rest_seconds: number | null;
  notes: string | null;
};
type TutorialPlayerProps = {
  videoUrl: string;
  exerciseName: string;
  onClose: () => void;
};

function TutorialPlayer({
  videoUrl,
  exerciseName,
  onClose,
}: TutorialPlayerProps) {
  const player = useVideoPlayer(videoUrl, (videoPlayer) => {
    videoPlayer.play();
  });

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.playerScreen}>
        <Pressable onPress={onClose} style={styles.closePlayerButton}>
          <Text style={styles.closePlayerText}>← CLOSE VIDEO</Text>
        </Pressable>

        <Text style={styles.playerTitle}>{exerciseName} Tutorial</Text>

        <VideoView
          style={styles.videoPlayer}
          player={player}
          nativeControls
          contentFit="contain"
        />
      </View>
    </Modal>
  );
}
export default function WorkoutDayScreen() {
  const router = useRouter();

  const { workoutDayId } = useLocalSearchParams<{
    workoutDayId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [workoutDay, setWorkoutDay] = useState<WorkoutDay | null>(null);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [workoutExercises, setWorkoutExercises] = useState<WorkoutExercise[]>(
    [],
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState("");
  const [sets, setSets] = useState("");
  const [reps, setReps] = useState("");
  const [distance, setDistance] = useState("");
  const [duration, setDuration] = useState("");
  const [rest, setRest] = useState("");
  const [notes, setNotes] = useState("");
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    exerciseName: string;
  } | null>(null);

  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);
  const availableExercises = library.filter(
    (exercise) => !exercise.is_archived,
  );
  const loadWorkout = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !workoutDayId) {
      setWorkoutDay(null);
      setLibrary([]);
      setWorkoutExercises([]);
      setErrorMessage("Unable to access this workout.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const { data: day, error: dayError } = await supabase
        .from("workout_days")
        .select("id, title, week_number, day_number, notes")
        .eq("id", workoutDayId)
        .eq("coach_id", user.id)
        .maybeSingle();

      if (dayError) throw dayError;

      if (!day) {
        setWorkoutDay(null);
        setLibrary([]);
        setWorkoutExercises([]);
        setErrorMessage("Workout not found or you don't have access to it.");
        return;
      }

      const { data: libraryData, error: libraryError } = await supabase
        .from("exercise_library")
        .select("id, name, is_archived")
        .eq("coach_id", user.id)
        .order("name", { ascending: true });

      if (libraryError) throw libraryError;

      const { data: exerciseData, error: exerciseError } = await supabase
        .from("workout_exercises")
        .select(
          "id, exercise_id, position, sets, reps, distance_meters, duration_seconds, rest_seconds, notes",
        )
        .eq("workout_day_id", workoutDayId)
        .eq("coach_id", user.id)
        .order("position", { ascending: true });

      if (exerciseError) throw exerciseError;

      setWorkoutDay(day);
      setLibrary(libraryData ?? []);
      setWorkoutExercises(exerciseData ?? []);
    } catch (error) {
      console.error("Load workout error:", error);

      setWorkoutDay(null);
      setLibrary([]);
      setWorkoutExercises([]);
      setErrorMessage("Unable to load this workout.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.id, workoutDayId]);

  useFocusEffect(
    useCallback(() => {
      loadWorkout();
    }, [loadWorkout]),
  );

  async function handleAddExercise() {
    if (!user?.id || !workoutDay || saving) return;

    if (!selectedExerciseId) {
      Alert.alert(
        "Select an Exercise",
        "Choose an exercise from your library.",
      );
      return;
    }

    // Empty fields are optional. Otherwise, accept whole numbers.
    const wholeNumber = (value: string): number | null => {
      if (value.trim() === "") return null;

      const parsed = Number(value);

      if (!Number.isInteger(parsed) || parsed < 0) {
        return NaN;
      }

      return parsed;
    };

    const parsedSets = wholeNumber(sets);
    const parsedDuration = wholeNumber(duration);
    const parsedRest = wholeNumber(rest);

    const parsedDistance = distance.trim() === "" ? null : Number(distance);

    if (
      Number.isNaN(parsedSets) ||
      (parsedSets !== null && parsedSets < 1) ||
      Number.isNaN(parsedDuration) ||
      Number.isNaN(parsedRest) ||
      (parsedDistance !== null &&
        (!Number.isFinite(parsedDistance) || parsedDistance < 0))
    ) {
      Alert.alert(
        "Check Your Numbers",
        "Sets must be a whole number of at least 1. Duration and rest must be nonnegative whole numbers. Distance must be nonnegative.",
      );
      return;
    }

    // Add the new exercise after the current last position.
    const nextPosition =
      workoutExercises.reduce(
        (highest, exercise) => Math.max(highest, exercise.position),
        0,
      ) + 1;

    setSaving(true);

    try {
      const { error } = await supabase.from("workout_exercises").insert({
        coach_id: user.id,
        workout_day_id: workoutDay.id,
        exercise_id: selectedExerciseId,
        position: nextPosition,
        sets: parsedSets,
        reps: reps.trim() || null,
        distance_meters: parsedDistance,
        duration_seconds: parsedDuration,
        rest_seconds: parsedRest,
        notes: notes.trim() || null,
      });

      if (error) {
        if (error.code === "23505") {
          Alert.alert(
            "Workout Changed",
            "The exercise order changed. Refresh the workout and try again.",
          );
          return;
        }

        throw error;
      }

      setSelectedExerciseId("");
      setSets("");
      setReps("");
      setDistance("");
      setDuration("");
      setRest("");
      setNotes("");
      setShowForm(false);

      await loadWorkout();
    } catch (error) {
      console.error("Add exercise error:", error);

      Alert.alert("Unable to Add Exercise", "Please try again.");
    } finally {
      setSaving(false);
    }
  }
  async function handleWatchTutorial(
    workoutExerciseId: string,
    exerciseId: string,
    exerciseName: string,
  ) {
    if (!user?.id || loadingVideoId) return;

    setLoadingVideoId(workoutExerciseId);

    try {
      const { data: video, error: videoError } = await supabase
        .from("exercise_videos")
        .select("storage_path")
        .eq("exercise_id", exerciseId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (videoError) throw videoError;

      if (!video) {
        Alert.alert(
          "No Tutorial Yet",
          "This exercise doesn't have a tutorial video.",
        );
        return;
      }

      const { data, error: urlError } = await supabase.storage
        .from("exercise-tutorials")
        .createSignedUrl(video.storage_path, 60 * 60);

      if (urlError) throw urlError;

      if (!data?.signedUrl) {
        throw new Error("Could not create a video link.");
      }

      setPlayingVideo({
        url: data.signedUrl,
        exerciseName,
      });
    } catch (error) {
      console.error("Watch tutorial error:", error);

      Alert.alert(
        "Unable to Play Tutorial",
        "Check your connection and try again.",
      );
    } finally {
      setLoadingVideoId(null);
    }
  }
  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading workout...</Text>
      </View>
    );
  }

  if (errorMessage || !workoutDay) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {errorMessage || "Workout not found."}
        </Text>

        <Pressable onPress={loadWorkout}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>BACK TO PROGRAM</Text>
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
        <Text style={styles.backText}>← BACK TO PROGRAM</Text>
      </Pressable>

      <Text style={styles.dayLabel}>
        WEEK {workoutDay.week_number} · DAY {workoutDay.day_number}
      </Text>

      <Text style={styles.title}>{workoutDay.title}</Text>

      {!!workoutDay.notes && (
        <Text style={styles.description}>{workoutDay.notes}</Text>
      )}

      <Pressable
        style={styles.primaryButton}
        disabled={saving}
        onPress={() => setShowForm((current) => !current)}
      >
        <Text style={styles.primaryButtonText}>
          {showForm ? "CANCEL" : "+ ADD EXERCISE"}
        </Text>
      </Pressable>

      {showForm && (
        <View style={styles.form}>
          <Text style={styles.label}>SELECT AN EXERCISE *</Text>

          {availableExercises.length === 0 ? (
            <Text style={styles.helpText}>
              Your exercise library is empty. Create an exercise in the Exercise
              Library first, then return here.
            </Text>
          ) : (
            availableExercises.map((exercise) => (
              <Pressable
                key={exercise.id}
                style={[
                  styles.option,
                  selectedExerciseId === exercise.id && styles.selectedOption,
                ]}
                onPress={() => setSelectedExerciseId(exercise.id)}
                disabled={saving}
              >
                <Text
                  style={[
                    styles.optionText,
                    selectedExerciseId === exercise.id &&
                      styles.selectedOptionText,
                  ]}
                >
                  {exercise.name}
                </Text>
              </Pressable>
            ))
          )}

          <Text style={styles.label}>Sets</Text>
          <TextInput
            style={styles.input}
            value={sets}
            onChangeText={setSets}
            keyboardType="number-pad"
            placeholder="e.g. 4"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Reps</Text>
          <TextInput
            style={styles.input}
            value={reps}
            onChangeText={setReps}
            placeholder="e.g. 8 or 8–12"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Distance in Meters</Text>
          <TextInput
            style={styles.input}
            value={distance}
            onChangeText={setDistance}
            keyboardType="decimal-pad"
            placeholder="e.g. 25"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Duration in Seconds</Text>
          <TextInput
            style={styles.input}
            value={duration}
            onChangeText={setDuration}
            keyboardType="number-pad"
            placeholder="e.g. 60"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Rest in Seconds</Text>
          <TextInput
            style={styles.input}
            value={rest}
            onChangeText={setRest}
            keyboardType="number-pad"
            placeholder="e.g. 90"
            placeholderTextColor="#777777"
            editable={!saving}
          />

          <Text style={styles.label}>Exercise Notes</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Optional coaching instructions"
            placeholderTextColor="#777777"
            multiline
            textAlignVertical="top"
            editable={!saving}
          />

          <Pressable
            style={[styles.primaryButton, saving && styles.disabled]}
            onPress={handleAddExercise}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.primaryButtonText}>SAVE EXERCISE</Text>
            )}
          </Pressable>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          EXERCISES ({workoutExercises.length})
        </Text>

        <Pressable onPress={loadWorkout} disabled={saving}>
          <Text style={styles.actionText}>REFRESH</Text>
        </Pressable>
      </View>

      {workoutExercises.length === 0 ? (
        <Text style={styles.helpText}>
          No exercises added to this workout yet.
        </Text>
      ) : (
        workoutExercises.map((exercise) => {
          const libraryExercise = library.find(
            (item) => item.id === exercise.exercise_id,
          );

          return (
            <View key={exercise.id} style={styles.exerciseCard}>
              <Text style={styles.exerciseName}>
                {exercise.position}.{" "}
                {libraryExercise?.name ?? "Exercise unavailable"}
              </Text>

              {exercise.sets !== null && (
                <Text style={styles.exerciseDetail}>Sets: {exercise.sets}</Text>
              )}

              {!!exercise.reps && (
                <Text style={styles.exerciseDetail}>Reps: {exercise.reps}</Text>
              )}

              {exercise.distance_meters !== null && (
                <Text style={styles.exerciseDetail}>
                  Distance: {exercise.distance_meters} m
                </Text>
              )}

              {exercise.duration_seconds !== null && (
                <Text style={styles.exerciseDetail}>
                  Duration: {exercise.duration_seconds} sec
                </Text>
              )}

              {exercise.rest_seconds !== null && (
                <Text style={styles.exerciseDetail}>
                  Rest: {exercise.rest_seconds} sec
                </Text>
              )}

              {!!exercise.notes && (
                <Text style={styles.exerciseDetail}>
                  Notes: {exercise.notes}
                </Text>
              )}
              <Pressable
                style={styles.watchButton}
                disabled={loadingVideoId !== null}
                onPress={() =>
                  handleWatchTutorial(
                    exercise.id,
                    exercise.exercise_id,
                    libraryExercise?.name ?? "Exercise",
                  )
                }
              >
                {loadingVideoId === exercise.id ? (
                  <ActivityIndicator color="#41e6b4" />
                ) : (
                  <Text style={styles.watchButtonText}>▶ WATCH TUTORIAL</Text>
                )}
              </Pressable>
            </View>
          );
        })
      )}
      {playingVideo && (
        <TutorialPlayer
          videoUrl={playingVideo.url}
          exerciseName={playingVideo.exerciseName}
          onClose={() => setPlayingVideo(null)}
        />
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
  backText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginBottom: 24,
  },
  actionText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 12,
  },
  dayLabel: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
  },
  title: {
    color: "#ffffff",
    fontSize: 27,
    fontWeight: "900",
    marginTop: 8,
  },
  description: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 12,
  },
  primaryButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 9,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  primaryButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  disabled: {
    opacity: 0.5,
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
    marginTop: 18,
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
  option: {
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    padding: 14,
    marginBottom: 8,
  },
  selectedOption: {
    backgroundColor: "#41e6b4",
    borderColor: "#41e6b4",
  },
  optionText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  selectedOptionText: {
    color: "#080b0b",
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
  helpText: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 10,
  },
  exerciseCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginBottom: 12,
  },
  exerciseName: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "bold",
  },
  exerciseDetail: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 8,
  },
  watchButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 16,
    alignItems: "center",
  },

  watchButtonText: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
  },

  playerScreen: {
    flex: 1,
    backgroundColor: "#080b0b",
    paddingHorizontal: 24,
    paddingTop: 60,
  },

  closePlayerButton: {
    alignSelf: "flex-start",
    paddingVertical: 12,
  },

  closePlayerText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
  },

  playerTitle: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "bold",
    marginTop: 20,
    marginBottom: 24,
  },

  videoPlayer: {
    width: "100%",
    height: 300,
    backgroundColor: "#000000",
  },
});

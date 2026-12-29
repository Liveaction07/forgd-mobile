import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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
import CompletedSetHistory from "../../../../components/CompletedSetHistory";
import { useAuth } from "../../../../contexts/AuthContext";
import { supabase } from "../../../../lib/supabase";
type WorkoutDay = {
  id: string;
  program_id: string;
  title: string;
  week_number: number;
  day_number: number;
  notes: string | null;
};
type WorkoutCompletion = {
  id: string;
  notes: string | null;
  completed_at: string;
  session_id: string | null;
};
type WorkoutSession = {
  id: string;
  status: string;
  started_at: string;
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

type LibraryExercise = {
  id: string;
  name: string;
  instructions: string | null;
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
        <Pressable
          style={styles.closePlayerButton}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close tutorial video"
        >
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
type SetLog = {
  id: string;
  set_number: number;
  reps: number | null;
  weight: number | null;
  weight_unit: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
};

type SetTrackerProps = {
  sessionId: string;
  workoutExerciseId: string;
};

function SetTracker({ sessionId, workoutExerciseId }: SetTrackerProps) {
  const [sets, setSets] = useState<SetLog[]>([]);
  const [loadingSets, setLoadingSets] = useState(true);
  const [savingSet, setSavingSet] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [weightUnit, setWeightUnit] = useState<"lb" | "kg">("lb");
  const [distance, setDistance] = useState("");
  const [duration, setDuration] = useState("");

  const loadSets = useCallback(async () => {
    setLoadingSets(true);
    setLoadError("");

    try {
      const { data, error } = await supabase
        .from("workout_set_logs")
        .select(
          "id, set_number, reps, weight, weight_unit, distance_meters, duration_seconds",
        )
        .eq("session_id", sessionId)
        .eq("workout_exercise_id", workoutExerciseId)
        .order("set_number", { ascending: true });

      if (error) throw error;

      setSets(data ?? []);
    } catch (error) {
      console.error("Load sets error:", error);
      setSets([]);
      setLoadError("Unable to load your sets.");
    } finally {
      setLoadingSets(false);
    }
  }, [sessionId, workoutExerciseId]);

  useEffect(() => {
    loadSets();
  }, [loadSets]);

  async function handleSaveSet() {
    if (savingSet || loadingSets || loadError) return;

    const repsText = reps.trim();
    const weightText = weight.trim();
    const distanceText = distance.trim();
    const durationText = duration.trim();

    if (!repsText && !weightText && !distanceText && !durationText) {
      Alert.alert(
        "Enter a Result",
        "Enter reps, weight, distance, or duration for this set.",
      );
      return;
    }

    const parsedReps = repsText ? Number(repsText) : null;
    const parsedWeight = weightText ? Number(weightText) : null;
    const parsedDistance = distanceText ? Number(distanceText) : null;
    const parsedDuration = durationText ? Number(durationText) : null;

    if (
      (parsedReps !== null &&
        (!Number.isInteger(parsedReps) || parsedReps < 0)) ||
      (parsedWeight !== null &&
        (!Number.isFinite(parsedWeight) || parsedWeight < 0)) ||
      (parsedDistance !== null &&
        (!Number.isFinite(parsedDistance) || parsedDistance < 0)) ||
      (parsedDuration !== null &&
        (!Number.isInteger(parsedDuration) || parsedDuration < 0))
    ) {
      Alert.alert(
        "Check Your Results",
        "Reps and duration must be nonnegative whole numbers. Weight and distance must be nonnegative numbers.",
      );
      return;
    }

    const nextSetNumber =
      sets.reduce((highest, item) => Math.max(highest, item.set_number), 0) + 1;

    setSavingSet(true);

    try {
      const { error } = await supabase.from("workout_set_logs").insert({
        session_id: sessionId,
        workout_exercise_id: workoutExerciseId,
        set_number: nextSetNumber,
        reps: parsedReps,
        weight: parsedWeight,
        weight_unit: parsedWeight === null ? null : weightUnit,
        distance_meters: parsedDistance,
        duration_seconds: parsedDuration,
      });

      if (error) {
        if (error.code === "23505") {
          Alert.alert(
            "Set Already Exists",
            "The set list changed. Refresh it and try again.",
          );
          await loadSets();
          return;
        }

        throw error;
      }

      setReps("");
      setWeight("");
      setDistance("");
      setDuration("");

      await loadSets();
    } catch (error) {
      console.error("Save set error:", error);

      Alert.alert(
        "Unable to Save Set",
        "Please check your connection and try again.",
      );
    } finally {
      setSavingSet(false);
    }
  }

  return (
    <View style={styles.setTracker}>
      <Text style={styles.setTrackerTitle}>YOUR SETS</Text>

      {loadingSets ? (
        <ActivityIndicator color="#41e6b4" />
      ) : loadError ? (
        <View>
          <Text style={styles.setError}>{loadError}</Text>

          <Pressable onPress={loadSets}>
            <Text style={styles.setRetry}>TRY AGAIN</Text>
          </Pressable>
        </View>
      ) : sets.length === 0 ? (
        <Text style={styles.setEmpty}>No sets logged yet.</Text>
      ) : (
        sets.map((item) => (
          <View key={item.id} style={styles.savedSet}>
            <Text style={styles.savedSetTitle}>SET {item.set_number}</Text>

            {item.reps !== null && (
              <Text style={styles.savedSetDetail}>Reps: {item.reps}</Text>
            )}

            {item.weight !== null && (
              <Text style={styles.savedSetDetail}>
                Weight: {item.weight} {item.weight_unit}
              </Text>
            )}

            {item.distance_meters !== null && (
              <Text style={styles.savedSetDetail}>
                Distance: {item.distance_meters} m
              </Text>
            )}

            {item.duration_seconds !== null && (
              <Text style={styles.savedSetDetail}>
                Duration: {item.duration_seconds} sec
              </Text>
            )}
          </View>
        ))
      )}

      <Text style={styles.setLabel}>Reps</Text>
      <TextInput
        style={styles.setInput}
        value={reps}
        onChangeText={setReps}
        keyboardType="number-pad"
        placeholder="e.g. 8"
        placeholderTextColor="#777777"
        editable={!savingSet}
      />

      <Text style={styles.setLabel}>Weight</Text>
      <TextInput
        style={styles.setInput}
        value={weight}
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        placeholder="e.g. 135"
        placeholderTextColor="#777777"
        editable={!savingSet}
      />

      <View style={styles.unitRow}>
        {(["lb", "kg"] as const).map((unit) => (
          <Pressable
            key={unit}
            style={[
              styles.unitButton,
              weightUnit === unit && styles.unitSelected,
            ]}
            onPress={() => setWeightUnit(unit)}
            disabled={savingSet}
          >
            <Text
              style={[
                styles.unitText,
                weightUnit === unit && styles.unitSelectedText,
              ]}
            >
              {unit.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.setLabel}>Distance in Meters</Text>
      <TextInput
        style={styles.setInput}
        value={distance}
        onChangeText={setDistance}
        keyboardType="decimal-pad"
        placeholder="Optional, e.g. 25"
        placeholderTextColor="#777777"
        editable={!savingSet}
      />

      <Text style={styles.setLabel}>Duration in Seconds</Text>
      <TextInput
        style={styles.setInput}
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        placeholder="Optional, e.g. 60"
        placeholderTextColor="#777777"
        editable={!savingSet}
      />

      <Pressable
        style={[
          styles.saveSetButton,
          (savingSet || loadingSets || !!loadError) && styles.saveSetDisabled,
        ]}
        onPress={handleSaveSet}
        disabled={savingSet || loadingSets || !!loadError}
        accessibilityRole="button"
        accessibilityLabel="Save set"
      >
        {savingSet ? (
          <ActivityIndicator color="#080b0b" />
        ) : (
          <Text style={styles.saveSetButtonText}>SAVE SET</Text>
        )}
      </Pressable>
    </View>
  );
}

export default function AthleteWorkoutDay() {
  const router = useRouter();

  const { workoutDayId } = useLocalSearchParams<{
    workoutDayId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [day, setDay] = useState<WorkoutDay | null>(null);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    exerciseName: string;
  } | null>(null);
  const [completionNotes, setCompletionNotes] = useState("");
  const [completing, setCompleting] = useState(false);
  const [completions, setCompletions] = useState<WorkoutCompletion[]>([]);

  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(
    null,
  );

  const [loadingSession, setLoadingSession] = useState(true);
  const [startingSession, setStartingSession] = useState(false);
  const [sessionError, setSessionError] = useState("");
  async function handleWatchTutorial(
    workoutExerciseId: string,
    exerciseId: string,
    exerciseName: string,
  ) {
    if (!user?.id || loadingVideoId) return;

    setLoadingVideoId(workoutExerciseId);

    try {
      // Find the most recently uploaded tutorial for this exercise.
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
          "Your coach hasn't added a tutorial for this exercise.",
        );
        return;
      }

      // Generate a temporary link to the private video.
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
      console.error("Athlete tutorial error:", error);

      Alert.alert(
        "Unable to Play Tutorial",
        "Please check your connection and try again.",
      );
    } finally {
      setLoadingVideoId(null);
    }
  }
  const loadWorkout = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !workoutDayId) {
      setDay(null);
      setExercises([]);
      setLibrary([]);
      setErrorMessage("Unable to access this workout.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // RLS restricts this to an assigned workout day.
      const { data: dayData, error: dayError } = await supabase
        .from("workout_days")
        .select("id, program_id,title, week_number, day_number, notes")
        .eq("id", workoutDayId)
        .maybeSingle();

      if (dayError) throw dayError;

      if (!dayData) {
        setDay(null);
        setExercises([]);
        setLibrary([]);
        setErrorMessage("Workout not found or you don't have access to it.");
        return;
      }

      const { data: exerciseData, error: exerciseError } = await supabase
        .from("workout_exercises")
        .select(
          "id, exercise_id, position, sets, reps, distance_meters, duration_seconds, rest_seconds, notes",
        )
        .eq("workout_day_id", workoutDayId)
        .order("position", { ascending: true });

      if (exerciseError) throw exerciseError;

      const exerciseRows = exerciseData ?? [];
      const exerciseIds = [
        ...new Set(exerciseRows.map((exercise) => exercise.exercise_id)),
      ];

      let libraryRows: LibraryExercise[] = [];

      if (exerciseIds.length > 0) {
        const { data: libraryData, error: libraryError } = await supabase
          .from("exercise_library")
          .select("id, name, instructions")
          .in("id", exerciseIds);

        if (libraryError) throw libraryError;

        libraryRows = libraryData ?? [];

        // Avoid presenting missing permissions as an empty workout.
        if (libraryRows.length !== exerciseIds.length) {
          throw new Error("Some exercise details could not be loaded.");
        }
      }

      // Load this athlete's previous completions for this workout.
      const { data: completionData, error: historyError } = await supabase
        .from("workout_completions")
        .select("id, notes, completed_at, session_id")
        .eq("athlete_id", user.id)
        .eq("workout_day_id", workoutDayId)
        .order("completed_at", { ascending: false })
        .limit(20);

      if (historyError) throw historyError;

      setDay(dayData);
      setExercises(exerciseRows);
      setLibrary(libraryRows);
      setCompletions(completionData ?? []);
    } catch (error) {
      console.error("Load athlete workout error:", error);
      setDay(null);
      setExercises([]);
      setLibrary([]);
      setErrorMessage("Unable to load this workout.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.id, workoutDayId]);
  const loadOpenSession = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !workoutDayId) {
      setActiveSession(null);
      setLoadingSession(false);
      return;
    }

    setLoadingSession(true);
    setSessionError("");

    try {
      const { data, error } = await supabase
        .from("workout_sessions")
        .select("id, status, started_at")
        .eq("athlete_id", user.id)
        .eq("workout_day_id", workoutDayId)
        .eq("status", "in_progress")
        .maybeSingle();

      if (error) throw error;

      setActiveSession(data);
    } catch (error) {
      console.error("Load workout session error:", error);
      setActiveSession(null);
      setSessionError("Unable to check for an open workout.");
    } finally {
      setLoadingSession(false);
    }
  }, [authLoading, user?.id, workoutDayId]);
  useFocusEffect(
    useCallback(() => {
      loadWorkout();
      loadOpenSession();
    }, [loadWorkout, loadOpenSession]),
  );
  async function handleCompleteWorkout() {
    if (!user?.id || completing) return;

    if (!activeSession) {
      Alert.alert(
        "Start Your Workout",
        "Start a workout session before completing it.",
      );
      return;
    }

    setCompleting(true);

    try {
      const { error } = await supabase.rpc("complete_workout_session", {
        p_session_id: activeSession.id,
        p_notes: completionNotes.trim() || null,
      });

      if (error) throw error;

      setCompletionNotes("");
      setActiveSession(null);

      // Refresh the existing completion-history section.
      await loadWorkout();

      Alert.alert(
        "Workout Complete!",
        "Your workout and notes have been saved.",
      );
    } catch (error) {
      console.error("Complete workout error:", error);

      Alert.alert(
        "Unable to Complete Workout",
        "Please check your connection and try again.",
      );
    } finally {
      setCompleting(false);
    }
  }
  async function handleStartWorkout() {
    if (!user?.id || !day || startingSession || activeSession) return;

    setStartingSession(true);
    setSessionError("");

    try {
      // Find the athlete's assignment for this program.
      const { data: assignment, error: assignmentError } = await supabase
        .from("program_assignments")
        .select("id")
        .eq("program_id", day.program_id)
        .eq("athlete_id", user.id)
        .maybeSingle();

      if (assignmentError) throw assignmentError;

      if (!assignment) {
        setSessionError("This program may no longer be assigned to you.");
        return;
      }

      const { data: session, error: sessionError } = await supabase
        .from("workout_sessions")
        .insert({
          assignment_id: assignment.id,
          workout_day_id: day.id,
          athlete_id: user.id,
        })
        .select("id, status, started_at")
        .single();

      if (sessionError) {
        // If an open session already exists, load it instead.
        if (sessionError.code === "23505") {
          await loadOpenSession();
          return;
        }

        throw sessionError;
      }

      setActiveSession(session);

      Alert.alert("Workout Started", "Your workout session is ready.");
    } catch (error) {
      console.error("Start workout error:", error);
      setSessionError("Unable to start your workout.");
    } finally {
      setStartingSession(false);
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

  if (errorMessage || !day) {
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO PROGRAM</Text>
      </Pressable>

      <Text style={styles.dayLabel}>
        WEEK {day.week_number} · DAY {day.day_number}
      </Text>

      <Text style={styles.title}>{day.title}</Text>

      {!!day.notes && <Text style={styles.description}>{day.notes}</Text>}
      {/* WORKOUT SESSION */}
      <View style={styles.sessionCard}>
        <Text style={styles.sessionTitle}>WORKOUT SESSION</Text>

        {loadingSession ? (
          <ActivityIndicator color="#41e6b4" />
        ) : sessionError ? (
          <View>
            <Text style={styles.sessionError}>{sessionError}</Text>

            <Pressable onPress={loadOpenSession}>
              <Text style={styles.sessionRetry}>TRY AGAIN</Text>
            </Pressable>
          </View>
        ) : activeSession ? (
          <Text style={styles.sessionActive}>WORKOUT IN PROGRESS</Text>
        ) : (
          <Pressable
            style={styles.startButton}
            onPress={handleStartWorkout}
            disabled={startingSession}
          >
            {startingSession ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.startButtonText}>START WORKOUT</Text>
            )}
          </Pressable>
        )}
      </View>

      <Text style={styles.sectionTitle}>EXERCISES ({exercises.length})</Text>

      {exercises.length === 0 ? (
        <Text style={styles.emptyText}>
          Your coach hasn't added exercises to this workout yet.
        </Text>
      ) : (
        exercises.map((exercise) => {
          const details = library.find(
            (item) => item.id === exercise.exercise_id,
          );

          return (
            <View key={exercise.id} style={styles.exerciseCard}>
              <Text style={styles.exerciseName}>
                {exercise.position}. {details?.name ?? "Exercise"}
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
                  Coach's notes: {exercise.notes}
                </Text>
              )}

              {!!details?.instructions && (
                <Text style={styles.exerciseDetail}>
                  Instructions: {details.instructions}
                </Text>
              )}

              <Pressable
                style={styles.watchButton}
                disabled={loadingVideoId !== null}
                onPress={() =>
                  handleWatchTutorial(
                    exercise.id,
                    exercise.exercise_id,
                    details?.name ?? "Exercise",
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Watch ${
                  details?.name ?? "exercise"
                } tutorial`}
              >
                {loadingVideoId === exercise.id ? (
                  <ActivityIndicator color="#41e6b4" />
                ) : (
                  <Text style={styles.watchButtonText}>▶ WATCH TUTORIAL</Text>
                )}
              </Pressable>
              {activeSession && (
                <SetTracker
                  sessionId={activeSession.id}
                  workoutExerciseId={exercise.id}
                />
              )}
            </View>
          );
        })
      )}
      {/* COMPLETE WORKOUT */}
      <View style={styles.completionContainer}>
        <Text style={styles.completionTitle}>FINISH WORKOUT</Text>

        <Text style={styles.completionLabel}>
          Add a note for your coach (optional)
        </Text>

        <TextInput
          style={styles.completionInput}
          value={completionNotes}
          onChangeText={setCompletionNotes}
          placeholder="How did the workout go?"
          placeholderTextColor="#777777"
          multiline
          textAlignVertical="top"
          maxLength={1000}
          editable={!completing}
        />

        <Pressable
          style={[
            styles.completeButton,
            (completing || loadingSession || !activeSession) &&
              styles.completeButtonDisabled,
          ]}
          onPress={handleCompleteWorkout}
          disabled={completing || loadingSession || !activeSession}
          accessibilityRole="button"
          accessibilityLabel="Complete workout"
        >
          {completing ? (
            <ActivityIndicator color="#080b0b" />
          ) : (
            <Text style={styles.completeButtonText}>COMPLETE WORKOUT</Text>
          )}
        </Pressable>
      </View>
      {/* WORKOUT COMPLETION HISTORY */}
      <View style={styles.historyContainer}>
        <Text style={styles.historyTitle}>WORKOUT HISTORY</Text>

        {completions.length === 0 ? (
          <Text style={styles.historyEmpty}>
            You haven't completed this workout yet.
          </Text>
        ) : (
          completions.map((completion) => (
            <View key={completion.id} style={styles.historyCard}>
              <Text style={styles.historyDate}>
                {new Date(completion.completed_at).toLocaleString()}
              </Text>

              <Text style={styles.historyNotes}>
                {completion.notes || "No notes for this completion."}
              </Text>
              {completion.session_id && (
                <CompletedSetHistory sessionId={completion.session_id} />
              )}
            </View>
          ))
        )}
      </View>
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
    alignItems: "center",
    justifyContent: "center",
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
  sectionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 36,
    marginBottom: 16,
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
  completionContainer: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginTop: 28,
  },

  completionTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
  },

  completionLabel: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 16,
    marginBottom: 8,
  },

  completionInput: {
    backgroundColor: "#080b0b",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    padding: 14,
    color: "#ffffff",
    minHeight: 100,
  },

  completeButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 18,
  },

  completeButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
    letterSpacing: 1,
  },

  completeButtonDisabled: {
    opacity: 0.5,
  },
  historyContainer: {
    marginTop: 32,
  },

  historyTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 14,
  },

  historyEmpty: {
    color: "#999999",
    fontSize: 14,
  },

  historyCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
  },

  historyDate: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
  },

  historyNotes: {
    color: "#ffffff",
    fontSize: 14,
    marginTop: 8,
  },
  sessionCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginTop: 24,
  },

  sessionTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 12,
  },

  sessionActive: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
  },

  sessionError: {
    color: "#ff7777",
    fontSize: 14,
  },

  sessionRetry: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 12,
  },

  startButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
  },

  startButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  setTracker: {
    borderTopWidth: 1,
    borderTopColor: "#293232",
    marginTop: 20,
    paddingTop: 18,
  },

  setTrackerTitle: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "bold",
    marginBottom: 12,
  },

  setEmpty: {
    color: "#999999",
    fontSize: 13,
  },

  setError: {
    color: "#ff7777",
    fontSize: 13,
  },

  setRetry: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 8,
  },

  savedSet: {
    backgroundColor: "#080b0b",
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },

  savedSetTitle: {
    color: "#41e6b4",
    fontWeight: "bold",
  },

  savedSetDetail: {
    color: "#ffffff",
    fontSize: 13,
    marginTop: 5,
  },

  setLabel: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "bold",
    marginTop: 14,
    marginBottom: 6,
  },

  setInput: {
    backgroundColor: "#080b0b",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    color: "#ffffff",
    padding: 12,
  },

  unitRow: {
    flexDirection: "row",
    marginTop: 8,
  },

  unitButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginRight: 8,
  },

  unitSelected: {
    backgroundColor: "#41e6b4",
  },

  unitText: {
    color: "#41e6b4",
    fontWeight: "bold",
  },

  unitSelectedText: {
    color: "#080b0b",
  },

  saveSetButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    padding: 14,
    alignItems: "center",
    marginTop: 18,
  },

  saveSetButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },

  saveSetDisabled: {
    opacity: 0.5,
  },
});

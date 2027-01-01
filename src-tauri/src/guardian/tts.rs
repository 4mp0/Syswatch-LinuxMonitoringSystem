use std::ffi::OsStr;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const SPEECH_TIMEOUT: Duration = Duration::from_secs(45);
const MISSING_ENGINE_MESSAGE: &str =
    "no speech engine found; install speech-dispatcher (spd-say) or espeak-ng, or set a custom voice command";
/// Clear, slower espeak defaults: American English, 140 wpm, lower pitch,
/// 40 ms word gaps, and boosted amplitude so every word is distinct.
const ESPEAK_CLARITY_ARGS: &[&str] = &[
    "-v", "en-us", "-s", "140", "-p", "42", "-P", "45", "-g", "4", "-a", "160",
];

/// A supported local text-to-speech command.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SpeechEngine {
    SpdSay,
    EspeakNg,
    Espeak,
    Festival,
    Custom { program: String, args: Vec<String> },
}

impl SpeechEngine {
    pub fn display_name(&self) -> String {
        match self {
            Self::SpdSay => "spd-say".into(),
            Self::EspeakNg => "espeak-ng".into(),
            Self::Espeak => "espeak".into(),
            Self::Festival => "festival".into(),
            Self::Custom { program, .. } => Path::new(program)
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or(program)
                .to_string(),
        }
    }
}

/// The concrete process invocation derived from an engine and a message.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SpeechInvocation {
    pub program: String,
    pub args: Vec<String>,
    pub stdin_text: Option<String>,
}

/// Human-readable explanation returned when no TTS backend is available.
pub fn missing_engine_message() -> &'static str {
    MISSING_ENGINE_MESSAGE
}

/// Resolves the configured override, or auto-detects the first supported Linux
/// speech engine found on `PATH` in order: spd-say, espeak-ng, espeak, festival.
pub fn resolve_speech_engine(voice_command: &str) -> Option<SpeechEngine> {
    resolve_speech_engine_with_path(voice_command, std::env::var_os("PATH").as_deref())
}

pub fn resolve_speech_engine_with_path(
    voice_command: &str,
    path: Option<&OsStr>,
) -> Option<SpeechEngine> {
    let trimmed = voice_command.trim();
    if !trimmed.is_empty() {
        let tokens = tokenize_command(trimmed);
        let program = tokens.first()?.clone();
        if !program_exists(&program, path) {
            return None;
        }
        return Some(SpeechEngine::Custom {
            program,
            args: tokens.into_iter().skip(1).collect(),
        });
    }

    for candidate in ["spd-say", "espeak-ng", "espeak", "festival"] {
        if !program_exists(candidate, path) {
            continue;
        }
        return Some(match candidate {
            "spd-say" => SpeechEngine::SpdSay,
            "espeak-ng" => SpeechEngine::EspeakNg,
            "espeak" => SpeechEngine::Espeak,
            _ => SpeechEngine::Festival,
        });
    }
    None
}

/// Splits a custom command template into argv tokens without invoking a shell.
///
/// Single quotes, double quotes and backslash escapes are supported. A
/// `{text}` token (or substring) is replaced with the spoken message; when
/// absent, the message is appended as the final argument.
pub fn tokenize_command(input: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;
    let mut has_token = false;
    let mut chars = input.chars();
    while let Some(character) = chars.next() {
        match quote {
            Some(active_quote) => {
                if character == '\\' {
                    if let Some(next) = chars.next() {
                        current.push(next);
                    } else {
                        current.push('\\');
                    }
                } else if character == active_quote {
                    quote = None;
                } else {
                    current.push(character);
                }
            }
            None => {
                if character.is_whitespace() {
                    if has_token {
                        tokens.push(std::mem::take(&mut current));
                        has_token = false;
                    }
                } else if character == '\'' || character == '"' {
                    quote = Some(character);
                    has_token = true;
                } else if character == '\\' {
                    match chars.next() {
                        Some(next) => current.push(next),
                        None => current.push('\\'),
                    }
                    has_token = true;
                } else {
                    current.push(character);
                    has_token = true;
                }
            }
        }
    }
    if has_token {
        tokens.push(current);
    }
    tokens
}

pub fn build_invocation(engine: &SpeechEngine, text: &str) -> SpeechInvocation {
    match engine {
        SpeechEngine::SpdSay => SpeechInvocation {
            program: "spd-say".into(),
            args: vec![text.to_string()],
            stdin_text: None,
        },
        SpeechEngine::EspeakNg => espeak_invocation("espeak-ng", text),
        SpeechEngine::Espeak => espeak_invocation("espeak", text),
        SpeechEngine::Festival => SpeechInvocation {
            program: "festival".into(),
            args: vec!["--tts".into()],
            stdin_text: Some(text.to_string()),
        },
        SpeechEngine::Custom { program, args } => {
            let mut has_placeholder = false;
            let mut final_args: Vec<String> = args
                .iter()
                .map(|argument| {
                    if argument.contains("{text}") {
                        has_placeholder = true;
                        argument.replace("{text}", text)
                    } else {
                        argument.clone()
                    }
                })
                .collect();
            if !has_placeholder {
                final_args.push(text.to_string());
            }
            SpeechInvocation {
                program: program.clone(),
                args: final_args,
                stdin_text: None,
            }
        }
    }
}

fn espeak_invocation(program: &str, text: &str) -> SpeechInvocation {
    let mut args: Vec<String> = ESPEAK_CLARITY_ARGS
        .iter()
        .map(|argument| (*argument).to_string())
        .collect();
    args.push(text.to_string());
    SpeechInvocation {
        program: program.into(),
        args,
        stdin_text: None,
    }
}

/// Speaks `text` using the configured command or auto-detected engine.
///
/// Returns the display name of the engine that handled the request.
pub async fn speak(text: &str, voice_command: &str) -> Result<String, String> {
    let engine =
        resolve_speech_engine(voice_command).ok_or_else(|| MISSING_ENGINE_MESSAGE.to_string())?;
    speak_with_engine(&engine, text).await
}

/// Speaks `text` with an already resolved engine.
pub async fn speak_with_engine(engine: &SpeechEngine, text: &str) -> Result<String, String> {
    let engine = engine.clone();
    let text = text.to_string();
    let display_name = engine.display_name();

    tokio::task::spawn_blocking(move || run_speech(&engine, &text))
        .await
        .map_err(|error| format!("speech task failed: {error}"))??;

    Ok(display_name)
}

fn run_speech(engine: &SpeechEngine, text: &str) -> Result<(), String> {
    let invocation = build_invocation(engine, text);
    let display_name = engine.display_name();
    let mut command = Command::new(&invocation.program);
    command
        .args(&invocation.args)
        .stdin(if invocation.stdin_text.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    let mut child = command
        .spawn()
        .map_err(|error| format!("failed to start {display_name}: {error}"))?;

    // Drain stderr concurrently so a noisy engine cannot block on a full pipe
    // while the parent is polling its exit status.
    let stderr_pipe = child.stderr.take();
    let stderr_reader = std::thread::spawn(move || {
        use std::io::Read;
        let mut stderr = String::new();
        if let Some(mut pipe) = stderr_pipe {
            let _ = pipe.read_to_string(&mut stderr);
        }
        stderr
    });

    if let Some(stdin_text) = invocation.stdin_text {
        if let Some(mut stdin) = child.stdin.take() {
            if let Err(error) = stdin.write_all(stdin_text.as_bytes()) {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stderr_reader.join();
                return Err(format!("failed to send text to {display_name}: {error}"));
            }
        }
    }

    let started = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if started.elapsed() >= SPEECH_TIMEOUT => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stderr_reader.join();
                return Err(format!(
                    "{display_name} timed out after {} seconds",
                    SPEECH_TIMEOUT.as_secs()
                ));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(25)),
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = stderr_reader.join();
                return Err(format!("failed while waiting for {display_name}: {error}"));
            }
        }
    };

    let stderr = stderr_reader.join().unwrap_or_default();
    if status.success() {
        return Ok(());
    }

    let detail = stderr.trim();
    if detail.is_empty() {
        Err(format!("{display_name} exited with {status}"))
    } else {
        Err(format!("{display_name} failed: {detail}"))
    }
}

fn program_exists(program: &str, path: Option<&OsStr>) -> bool {
    if program.is_empty() {
        return false;
    }
    let candidate = Path::new(program);
    if candidate.components().count() > 1 || program.contains('/') {
        return is_executable(candidate);
    }
    let Some(path) = path else {
        return false;
    };
    std::env::split_paths(path).any(|directory| is_executable(&directory.join(program)))
}

fn is_executable(path: &Path) -> bool {
    let Ok(metadata) = std::fs::metadata(path) else {
        return false;
    };
    if !metadata.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        metadata.permissions().mode() & 0o111 != 0
    }
    #[cfg(not(unix))]
    {
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_bin_dir(name: &str) -> PathBuf {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let directory = std::env::temp_dir().join(format!(
            "syswatch-tts-test-{name}-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).expect("creates temp dir");
        directory
    }

    fn create_fake_binary(directory: &Path, name: &str) -> PathBuf {
        let path = directory.join(name);
        fs::write(&path, b"#!/bin/sh\nexit 0\n").expect("writes fake binary");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut permissions = fs::metadata(&path).expect("metadata").permissions();
            permissions.set_mode(0o755);
            fs::set_permissions(&path, permissions).expect("sets executable bit");
        }
        path
    }

    #[test]
    fn tokenizes_quotes_and_escapes_without_a_shell() {
        assert_eq!(
            tokenize_command("espeak-ng -s 160 \"hello world\""),
            vec!["espeak-ng", "-s", "160", "hello world"]
        );
        assert_eq!(
            tokenize_command("spd-say -r -10"),
            vec!["spd-say", "-r", "-10"]
        );
        assert_eq!(
            tokenize_command("echo 'it\\'s' \\"),
            vec!["echo", "it's", "\\"]
        );
        assert!(tokenize_command("   ").is_empty());
    }

    #[test]
    fn builds_invocations_for_each_engine() {
        let spd = build_invocation(&SpeechEngine::SpdSay, "Memory warning");
        assert_eq!(spd.program, "spd-say");
        assert_eq!(spd.args, vec!["Memory warning"]);
        assert_eq!(spd.stdin_text, None);

        for (engine, program) in [
            (SpeechEngine::EspeakNg, "espeak-ng"),
            (SpeechEngine::Espeak, "espeak"),
        ] {
            let invocation = build_invocation(&engine, "Memory warning");
            assert_eq!(invocation.program, program);
            assert_eq!(
                invocation.args,
                vec![
                    "-v",
                    "en-us",
                    "-s",
                    "140",
                    "-p",
                    "42",
                    "-P",
                    "45",
                    "-g",
                    "4",
                    "-a",
                    "160",
                    "Memory warning",
                ]
            );
            assert_eq!(invocation.stdin_text, None);
        }

        let festival = build_invocation(&SpeechEngine::Festival, "Memory warning");
        assert_eq!(festival.program, "festival");
        assert_eq!(festival.args, vec!["--tts"]);
        assert_eq!(festival.stdin_text.as_deref(), Some("Memory warning"));

        let custom = SpeechEngine::Custom {
            program: "espeak-ng".into(),
            args: vec!["-s".into(), "160".into()],
        };
        let invocation = build_invocation(&custom, "Memory warning");
        assert_eq!(invocation.args, vec!["-s", "160", "Memory warning"]);

        let placeholder = SpeechEngine::Custom {
            program: "tts-helper".into(),
            args: vec!["--say".into(), "{text}".into(), "--quiet".into()],
        };
        let invocation = build_invocation(&placeholder, "Memory warning");
        assert_eq!(invocation.args, vec!["--say", "Memory warning", "--quiet"]);
    }

    #[test]
    fn auto_detection_prefers_installed_engines_in_order() {
        let directory = temp_bin_dir("autodetect");
        create_fake_binary(&directory, "festival");
        create_fake_binary(&directory, "espeak");
        let path = OsStr::new(directory.as_os_str());

        assert_eq!(
            resolve_speech_engine_with_path("", Some(path)),
            Some(SpeechEngine::Espeak)
        );

        create_fake_binary(&directory, "spd-say");
        assert_eq!(
            resolve_speech_engine_with_path("", Some(path)),
            Some(SpeechEngine::SpdSay)
        );

        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn speaks_with_custom_command_and_surfaces_stderr_failure() {
        let directory = temp_bin_dir("invoke");
        let ok_binary = create_fake_binary(&directory, "ok-tts");
        let fail_binary = directory.join("fail-tts");
        fs::write(
            &fail_binary,
            b"#!/bin/sh\necho 'engine exploded' >&2\nexit 7\n",
        )
        .expect("writes failing fake binary");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut permissions = fs::metadata(&fail_binary).expect("metadata").permissions();
            permissions.set_mode(0o755);
            fs::set_permissions(&fail_binary, permissions).expect("sets executable bit");
        }

        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("runtime");
        runtime.block_on(async {
            let ok_engine = SpeechEngine::Custom {
                program: ok_binary.to_string_lossy().into_owned(),
                args: vec!["{text}".into()],
            };
            assert_eq!(
                speak_with_engine(&ok_engine, "Memory warning")
                    .await
                    .expect("speaks"),
                "ok-tts"
            );

            let fail_engine = SpeechEngine::Custom {
                program: fail_binary.to_string_lossy().into_owned(),
                args: Vec::new(),
            };
            let error = speak_with_engine(&fail_engine, "Memory warning")
                .await
                .expect_err("surfaces stderr failure");
            assert!(error.contains("fail-tts"));
            assert!(error.contains("engine exploded"));
        });

        let _ = fs::remove_dir_all(directory);
    }

    #[test]
    fn custom_command_overrides_auto_detection_and_rejects_missing_program() {
        let directory = temp_bin_dir("custom");
        create_fake_binary(&directory, "my-speech");
        let path = OsStr::new(directory.as_os_str());

        assert_eq!(
            resolve_speech_engine_with_path("my-speech -r -10", Some(path)),
            Some(SpeechEngine::Custom {
                program: "my-speech".into(),
                args: vec!["-r".into(), "-10".into()],
            })
        );
        assert_eq!(
            resolve_speech_engine_with_path("missing-engine", Some(path)),
            None
        );
        assert_eq!(resolve_speech_engine_with_path("", Some(path)), None);

        let _ = fs::remove_dir_all(directory);
    }
}

//! 多协议 token / 用量提取
//!
//! 各家响应格式不同；统一抽到 TokenUsage 喂给预算 + 日志 + 同步。

use super::formats::LlmFormat;
use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Default, Serialize)]
pub struct TokenUsage {
    pub input_tokens: u32,
    pub output_tokens: u32,
    pub cache_read_tokens: u32,
    pub cache_creation_tokens: u32,
}

/// 流式累加：把单个 SSE `data:` chunk（已解析为 JSON）累进 `usage`。返回是否更新过。
///
/// 各家流式 usage 出现位置不同：
/// - Claude：`message_start.message.usage`（input + cache），`message_delta.usage.output_tokens`（累计）。
/// - OpenAI(含 Responses)：需在请求体注入 `stream_options.include_usage`，末个 chunk 顶层带 `usage`。
/// - Gemini：每个 chunk 带 `usageMetadata`，取最后一次即可。
pub fn accumulate_stream(format: LlmFormat, chunk: &Value, usage: &mut TokenUsage) -> bool {
    match format {
        LlmFormat::Claude => match chunk.get("type").and_then(|v| v.as_str()) {
            Some("message_start") => {
                if let Some(u) = chunk.get("message").and_then(|m| m.get("usage")) {
                    if let Some(i) = u.get("input_tokens").and_then(|v| v.as_u64()) {
                        usage.input_tokens = i as u32;
                    }
                    usage.cache_read_tokens = u
                        .get("cache_read_input_tokens")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(usage.cache_read_tokens as u64)
                        as u32;
                    usage.cache_creation_tokens = u
                        .get("cache_creation_input_tokens")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(usage.cache_creation_tokens as u64)
                        as u32;
                    return true;
                }
                false
            }
            Some("message_delta") => {
                if let Some(o) = chunk
                    .get("usage")
                    .and_then(|u| u.get("output_tokens"))
                    .and_then(|v| v.as_u64())
                {
                    usage.output_tokens = o as u32;
                    return true;
                }
                false
            }
            _ => false,
        },
        LlmFormat::OpenAI | LlmFormat::OpenAIResponses => {
            // usage 可能为 null（中间 chunk），仅在 object 时取值
            if let Some(u) = chunk.get("usage").filter(|v| v.is_object()) {
                let p = u
                    .get("prompt_tokens")
                    .or_else(|| u.get("input_tokens"))
                    .and_then(|v| v.as_u64());
                let c = u
                    .get("completion_tokens")
                    .or_else(|| u.get("output_tokens"))
                    .and_then(|v| v.as_u64());
                if let Some(p) = p {
                    usage.input_tokens = p as u32;
                }
                if let Some(c) = c {
                    usage.output_tokens = c as u32;
                }
                return p.is_some() || c.is_some();
            }
            false
        }
        LlmFormat::Gemini => {
            if let Some(u) = chunk.get("usageMetadata") {
                usage.input_tokens = u
                    .get("promptTokenCount")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(usage.input_tokens as u64) as u32;
                usage.output_tokens = u
                    .get("candidatesTokenCount")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(usage.output_tokens as u64) as u32;
                return true;
            }
            false
        }
        LlmFormat::Ollama | LlmFormat::Unknown => false,
    }
}

/// usage 是否含有效 token（用于决定流结束后是否落库，避免空行）。
pub fn has_tokens(u: &TokenUsage) -> bool {
    u.input_tokens > 0 || u.output_tokens > 0
}

pub fn extract(format: LlmFormat, response: &Value) -> Option<TokenUsage> {
    match format {
        LlmFormat::OpenAI => {
            let u = response.get("usage")?;
            Some(TokenUsage {
                input_tokens: u.get("prompt_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                output_tokens: u.get("completion_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                ..Default::default()
            })
        }
        LlmFormat::Claude => {
            let u = response.get("usage")?;
            Some(TokenUsage {
                input_tokens: u.get("input_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                output_tokens: u.get("output_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                cache_read_tokens: u.get("cache_read_input_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                cache_creation_tokens: u.get("cache_creation_input_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
            })
        }
        LlmFormat::OpenAIResponses => {
            let u = response.get("usage")?;
            Some(TokenUsage {
                input_tokens: u.get("input_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                output_tokens: u.get("output_tokens").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                ..Default::default()
            })
        }
        LlmFormat::Gemini => {
            let u = response.get("usageMetadata")?;
            Some(TokenUsage {
                input_tokens: u.get("promptTokenCount").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                output_tokens: u.get("candidatesTokenCount").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                ..Default::default()
            })
        }
        LlmFormat::Ollama => {
            Some(TokenUsage {
                input_tokens: response.get("prompt_eval_count").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                output_tokens: response.get("eval_count").and_then(|v| v.as_u64()).unwrap_or(0) as u32,
                ..Default::default()
            })
        }
        LlmFormat::Unknown => None,
    }
}

#[cfg(test)]
mod stream_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn claude_stream_accumulates_input_then_output() {
        let mut u = TokenUsage::default();
        // message_start 带 input + cache
        let start = json!({
            "type": "message_start",
            "message": { "usage": {
                "input_tokens": 100,
                "cache_read_input_tokens": 20,
                "cache_creation_input_tokens": 5
            }}
        });
        assert!(accumulate_stream(LlmFormat::Claude, &start, &mut u));
        // 中间 content_block_delta 不应改变 usage
        let mid = json!({"type": "content_block_delta", "delta": {"text": "hi"}});
        assert!(!accumulate_stream(LlmFormat::Claude, &mid, &mut u));
        // message_delta 带累计 output
        let delta = json!({"type": "message_delta", "usage": {"output_tokens": 42}});
        assert!(accumulate_stream(LlmFormat::Claude, &delta, &mut u));
        assert_eq!(u.input_tokens, 100);
        assert_eq!(u.output_tokens, 42);
        assert_eq!(u.cache_read_tokens, 20);
        assert_eq!(u.cache_creation_tokens, 5);
        assert!(has_tokens(&u));
    }

    #[test]
    fn openai_stream_ignores_null_usage_takes_final() {
        let mut u = TokenUsage::default();
        // 中间 chunk usage 为 null
        let mid = json!({"choices": [{"delta": {"content": "x"}}], "usage": null});
        assert!(!accumulate_stream(LlmFormat::OpenAI, &mid, &mut u));
        // 末个 chunk（include_usage）带 usage
        let last = json!({"choices": [], "usage": {"prompt_tokens": 12, "completion_tokens": 34}});
        assert!(accumulate_stream(LlmFormat::OpenAI, &last, &mut u));
        assert_eq!(u.input_tokens, 12);
        assert_eq!(u.output_tokens, 34);
    }

    #[test]
    fn gemini_stream_takes_last_usage_metadata() {
        let mut u = TokenUsage::default();
        let c = json!({"usageMetadata": {"promptTokenCount": 7, "candidatesTokenCount": 9}});
        assert!(accumulate_stream(LlmFormat::Gemini, &c, &mut u));
        assert_eq!(u.input_tokens, 7);
        assert_eq!(u.output_tokens, 9);
    }

    #[test]
    fn empty_usage_has_no_tokens() {
        assert!(!has_tokens(&TokenUsage::default()));
    }
}

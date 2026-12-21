use crate::models::DnsResult;
use hickory_resolver::proto::rr::RecordType;
use hickory_resolver::TokioAsyncResolver;
use std::net::IpAddr;
use std::str::FromStr;
use std::time::Instant;

pub async fn run_dns_lookup(query: String, record_type: String) -> DnsResult {
    let query_trimmed = query.trim().to_string();
    let query_type_upper = record_type.to_uppercase();

    if query_trimmed.is_empty() {
        return DnsResult {
            query,
            query_type: query_type_upper,
            records: vec![],
            duration_ms: 0,
            success: false,
            error: Some("Query cannot be empty.".to_string()),
        };
    }

    let resolver = match TokioAsyncResolver::tokio_from_system_conf() {
        Ok(res) => res,
        Err(e) => {
            return DnsResult {
                query,
                query_type: query_type_upper,
                records: vec![],
                duration_ms: 0,
                success: false,
                error: Some(format!("Failed to initialise DNS resolver: {}", e)),
            }
        }
    };

    let start = Instant::now();
    let mut records = Vec::new();

    let result = match query_type_upper.as_str() {
        "A" => match resolver.ipv4_lookup(query_trimmed.clone()).await {
            Ok(lookup) => {
                for ip in lookup.iter() {
                    records.push(ip.to_string());
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
        "AAAA" => match resolver.ipv6_lookup(query_trimmed.clone()).await {
            Ok(lookup) => {
                for ip in lookup.iter() {
                    records.push(ip.to_string());
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
        "MX" => match resolver.mx_lookup(query_trimmed.clone()).await {
            Ok(lookup) => {
                for mx in lookup.iter() {
                    records.push(format!(
                        "{} (preference: {})",
                        mx.exchange(),
                        mx.preference()
                    ));
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
        "NS" => match resolver.ns_lookup(query_trimmed.clone()).await {
            Ok(lookup) => {
                for ns in lookup.iter() {
                    records.push(ns.to_string());
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
        "TXT" => match resolver.txt_lookup(query_trimmed.clone()).await {
            Ok(lookup) => {
                for txt in lookup.iter() {
                    let txt_str = txt
                        .txt_data()
                        .iter()
                        .map(|b| String::from_utf8_lossy(b))
                        .collect::<Vec<_>>()
                        .join("");
                    records.push(txt_str);
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
        "CNAME" => {
            match resolver
                .lookup(query_trimmed.clone(), RecordType::CNAME)
                .await
            {
                Ok(lookup) => {
                    for record in lookup.iter() {
                        records.push(record.to_string());
                    }
                    Ok(())
                }
                Err(e) => Err(e.to_string()),
            }
        }
        "PTR" => {
            if let Ok(ip) = IpAddr::from_str(&query_trimmed) {
                match resolver.reverse_lookup(ip).await {
                    Ok(lookup) => {
                        for name in lookup.iter() {
                            records.push(name.to_string());
                        }
                        Ok(())
                    }
                    Err(e) => Err(e.to_string()),
                }
            } else {
                Err("Invalid IP address for reverse DNS (PTR) lookup.".to_string())
            }
        }
        _ => match resolver.lookup_ip(query_trimmed.clone()).await {
            Ok(lookup) => {
                for ip in lookup.iter() {
                    records.push(ip.to_string());
                }
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        },
    };

    let duration_ms = start.elapsed().as_millis() as u64;

    match result {
        Ok(()) => DnsResult {
            query,
            query_type: query_type_upper,
            records,
            duration_ms,
            success: true,
            error: None,
        },
        Err(err) => DnsResult {
            query,
            query_type: query_type_upper,
            records,
            duration_ms,
            success: false,
            error: Some(err),
        },
    }
}

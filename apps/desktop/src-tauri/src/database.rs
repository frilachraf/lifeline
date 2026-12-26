use std::{path::Path, sync::Mutex};

use rusqlite::{
    types::{ToSqlOutput, Value as SqlValue, ValueRef},
    Connection, ToSql,
};
use serde::Deserialize;
use serde_json::{Map, Value};
use tauri::State;

use crate::{text, Result};

pub struct Database(pub Mutex<Connection>);

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let connection = Connection::open(path)?;
    // Survives a crash or a power cut, and keeps reading fast while writing.
    connection.pragma_update(None, "journal_mode", "WAL")?;
    connection.pragma_update(None, "synchronous", "FULL")?;
    Ok(connection)
}

/// A value from the window. Only what SQLite itself can store is accepted.
#[derive(Deserialize)]
#[serde(untagged)]
pub enum Param {
    Null(()),
    Integer(i64),
    Real(f64),
    Text(String),
}

impl ToSql for Param {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(match self {
            Param::Null(()) => ToSqlOutput::Owned(SqlValue::Null),
            Param::Integer(value) => ToSqlOutput::Owned(SqlValue::Integer(*value)),
            Param::Real(value) => ToSqlOutput::Owned(SqlValue::Real(*value)),
            Param::Text(value) => ToSqlOutput::Borrowed(ValueRef::Text(value.as_bytes())),
        })
    }
}

#[derive(Deserialize)]
pub struct Statement {
    sql: String,
    params: Vec<Param>,
}

fn select(connection: &Connection, sql: &str, params: &[Param]) -> Result<Vec<Map<String, Value>>> {
    let mut statement = connection.prepare_cached(sql).map_err(text)?;
    let names: Vec<String> = statement
        .column_names()
        .into_iter()
        .map(String::from)
        .collect();
    let rows = statement
        .query_map(rusqlite::params_from_iter(params), |row| {
            names
                .iter()
                .enumerate()
                .map(|(index, name)| {
                    let value = match row.get_ref(index)? {
                        ValueRef::Integer(value) => value.into(),
                        ValueRef::Real(value) => value.into(),
                        ValueRef::Text(value) => String::from_utf8_lossy(value).into(),
                        ValueRef::Null | ValueRef::Blob(_) => Value::Null,
                    };
                    Ok((name.clone(), value))
                })
                .collect()
        })
        .map_err(text)?;
    rows.collect::<rusqlite::Result<_>>().map_err(text)
}

fn batch(connection: &mut Connection, statements: &[Statement]) -> Result<()> {
    // Dropped without a commit, the transaction undoes everything.
    let transaction = connection.transaction().map_err(text)?;
    for Statement { sql, params } in statements {
        transaction
            .prepare_cached(sql)
            .and_then(|mut statement| statement.execute(rusqlite::params_from_iter(params)))
            .map_err(text)?;
    }
    transaction.commit().map_err(text)
}

#[tauri::command(async)]
pub fn db_select(
    database: State<'_, Database>,
    sql: String,
    params: Vec<Param>,
) -> Result<Vec<Map<String, Value>>> {
    let connection = database.0.lock().map_err(text)?;
    select(&connection, &sql, &params)
}

#[tauri::command(async)]
pub fn db_batch(database: State<'_, Database>, statements: Vec<Statement>) -> Result<()> {
    batch(&mut *database.0.lock().map_err(text)?, &statements)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(connection: &mut Connection, statements: Value) -> Result<()> {
        let statements: Vec<Statement> = serde_json::from_value(statements).unwrap();
        batch(connection, &statements)
    }

    #[test]
    fn keeps_every_kind_of_value() {
        let mut connection = Connection::open_in_memory().unwrap();
        run(
            &mut connection,
            serde_json::json!([
                { "sql": "create table t (a, b, c, d)", "params": [] },
                { "sql": "insert into t values (?1, ?2, ?3, ?4)", "params": ["Été", 1767225600000i64, 0.5, null] },
            ]),
        )
        .unwrap();
        let rows = select(&connection, "select * from t", &[]).unwrap();
        assert_eq!(
            serde_json::to_value(rows).unwrap(),
            serde_json::json!([{ "a": "Été", "b": 1767225600000i64, "c": 0.5, "d": null }])
        );
    }

    #[test]
    fn a_failed_batch_changes_nothing() {
        let mut connection = Connection::open_in_memory().unwrap();
        run(
            &mut connection,
            serde_json::json!([{ "sql": "create table t (a primary key)", "params": [] }]),
        )
        .unwrap();
        let result = run(
            &mut connection,
            serde_json::json!([
                { "sql": "insert into t values (?1)", "params": [1] },
                { "sql": "insert into t values (?1)", "params": [1] },
            ]),
        );
        assert!(result.is_err());
        assert!(select(&connection, "select * from t", &[]).unwrap().is_empty());
    }
}

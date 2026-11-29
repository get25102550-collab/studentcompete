
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "achievements": {
                  Row: {
                    "awarded_on": string | null,"created_at": string,"description": string | null,"id": string,"is_public": boolean,"issuer": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "awarded_on"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_public"?: boolean,"issuer"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "awarded_on"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_public"?: boolean,"issuer"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_insights": {
                  Row: {
                    "created_at": string,"id": string,"input_hash": string,"kind": string,"model": string,"output": NonNullable<Json>,"subject_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"input_hash": string,"kind": string,"model": string,"output": NonNullable<Json>,"subject_id"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"input_hash"?: string,"kind"?: string,"model"?: string,"output"?: NonNullable<Json>,"subject_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage": {
                  Row: {
                    "created_at": string,"feature": string,"id": number,"ok": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feature": string,"id"?: number,"ok": boolean,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"feature"?: string,"id"?: number,"ok"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"app_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"assessment_attempts": {
                  Row: {
                    "answers": Json | null,"application_correct": number | null,"application_total": number | null,"assessment_id": number,"id": string,"knowledge_correct": number | null,"knowledge_total": number | null,"rubric_version_id": number,"started_at": string,"submitted_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: Json | null,"application_correct"?: number | null,"application_total"?: number | null,"assessment_id": number,"id"?: string,"knowledge_correct"?: number | null,"knowledge_total"?: number | null,"rubric_version_id": number,"started_at"?: string,"submitted_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "answers"?: Json | null,"application_correct"?: number | null,"application_total"?: number | null,"assessment_id"?: number,"id"?: string,"knowledge_correct"?: number | null,"knowledge_total"?: number | null,"rubric_version_id"?: number,"started_at"?: string,"submitted_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_attempts_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_attempts_rubric_version_id_fkey"
      columns: ["rubric_version_id"]
isOneToOne: false
      referencedRelation: "rubric_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_questions": {
                  Row: {
                    "assessment_id": number,"code": string | null,"correct_option": string,"explanation": string | null,"id": number,"kind": Database["public"]['Enums']["question_kind"],"options": NonNullable<Json>,"prompt": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": number,"code"?: string | null,"correct_option": string,"explanation"?: string | null,"id"?: number,"kind": Database["public"]['Enums']["question_kind"],"options": NonNullable<Json>,"prompt": string,"sort"?: number
                  }
                  Update: {
                    "assessment_id"?: number,"code"?: string | null,"correct_option"?: string,"explanation"?: string | null,"id"?: number,"kind"?: Database["public"]['Enums']["question_kind"],"options"?: NonNullable<Json>,"prompt"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_questions_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_results": {
                  Row: {
                    "ai_explanation": Json | null,"application_pct": number | null,"attempt_id": string | null,"created_at": string,"id": string,"knowledge_pct": number | null,"level": number | null,"method": Database["public"]['Enums']["result_method"],"rationale": string,"rubric_version_id": number,"skill_id": number,"status": Database["public"]['Enums']["result_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_explanation"?: Json | null,"application_pct"?: number | null,"attempt_id"?: string | null,"created_at"?: string,"id"?: string,"knowledge_pct"?: number | null,"level"?: number | null,"method": Database["public"]['Enums']["result_method"],"rationale": string,"rubric_version_id": number,"skill_id": number,"status": Database["public"]['Enums']["result_status"],"user_id": string
                  }
                  Update: {
                    "ai_explanation"?: Json | null,"application_pct"?: number | null,"attempt_id"?: string | null,"created_at"?: string,"id"?: string,"knowledge_pct"?: number | null,"level"?: number | null,"method"?: Database["public"]['Enums']["result_method"],"rationale"?: string,"rubric_version_id"?: number,"skill_id"?: number,"status"?: Database["public"]['Enums']["result_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "assessment_attempts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_rubric_version_id_fkey"
      columns: ["rubric_version_id"]
isOneToOne: false
      referencedRelation: "rubric_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"assessments": {
                  Row: {
                    "created_at": string,"description": string | null,"education_level": Database["public"]['Enums']["education_level"] | null,"id": number,"is_published": boolean,"kind": Database["public"]['Enums']["assessment_kind"],"skill_id": number,"task_brief": string | null,"time_limit_minutes": number | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"id"?: number,"is_published"?: boolean,"kind": Database["public"]['Enums']["assessment_kind"],"skill_id": number,"task_brief"?: string | null,"time_limit_minutes"?: number | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"id"?: number,"is_published"?: boolean,"kind"?: Database["public"]['Enums']["assessment_kind"],"skill_id"?: number,"task_brief"?: string | null,"time_limit_minutes"?: number | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessments_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "created_at": string,"credential_url": string | null,"file_path": string | null,"id": string,"is_public": boolean,"issued_on": string | null,"issuer": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credential_url"?: string | null,"file_path"?: string | null,"id"?: string,"is_public"?: boolean,"issued_on"?: string | null,"issuer": string,"title": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"credential_url"?: string | null,"file_path"?: string | null,"id"?: string,"is_public"?: boolean,"issued_on"?: string | null,"issuer"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"competition_bookmarks": {
                  Row: {
                    "competition_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "competition_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competition_bookmarks_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    }
                  ]
                },"competition_entries": {
                  Row: {
                    "competition_id": string | null,"competition_name": string,"created_at": string,"entered_on": string | null,"id": string,"is_public": boolean,"result": string | null,"team_name": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id"?: string | null,"competition_name": string,"created_at"?: string,"entered_on"?: string | null,"id"?: string,"is_public"?: boolean,"result"?: string | null,"team_name"?: string | null,"user_id": string
                  }
                  Update: {
                    "competition_id"?: string | null,"competition_name"?: string,"created_at"?: string,"entered_on"?: string | null,"id"?: string,"is_public"?: boolean,"result"?: string | null,"team_name"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competition_entries_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    }
                  ]
                },"competition_imports": {
                  Row: {
                    "competition_id": string | null,"created_at": string,"created_by": string | null,"data": NonNullable<Json>,"decided_at": string | null,"decided_by": string | null,"error": string | null,"id": string,"model": string | null,"query": string | null,"skill_suggestions": NonNullable<Json>,"source_kind": string,"source_url": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"data"?: NonNullable<Json>,"decided_at"?: string | null,"decided_by"?: string | null,"error"?: string | null,"id"?: string,"model"?: string | null,"query"?: string | null,"skill_suggestions"?: NonNullable<Json>,"source_kind": string,"source_url": string,"status"?: string
                  }
                  Update: {
                    "competition_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"data"?: NonNullable<Json>,"decided_at"?: string | null,"decided_by"?: string | null,"error"?: string | null,"id"?: string,"model"?: string | null,"query"?: string | null,"skill_suggestions"?: NonNullable<Json>,"source_kind"?: string,"source_url"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competition_imports_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    }
                  ]
                },"competition_requirements": {
                  Row: {
                    "competition_id": string,"required_level": number,"skill_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id": string,"required_level": number,"skill_id": number
                  }
                  Update: {
                    "competition_id"?: string,"required_level"?: number,"skill_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "competition_requirements_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competition_requirements_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"competition_skill_suggestions": {
                  Row: {
                    "competition_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"model": string | null,"new_description_th": string | null,"new_domain_id": number | null,"new_name_en": string | null,"new_name_th": string | null,"reason": string,"required_level": number,"similar_to": string | null,"similarity": number | null,"skill_id": number | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"model"?: string | null,"new_description_th"?: string | null,"new_domain_id"?: number | null,"new_name_en"?: string | null,"new_name_th"?: string | null,"reason": string,"required_level": number,"similar_to"?: string | null,"similarity"?: number | null,"skill_id"?: number | null,"status"?: string
                  }
                  Update: {
                    "competition_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"model"?: string | null,"new_description_th"?: string | null,"new_domain_id"?: number | null,"new_name_en"?: string | null,"new_name_th"?: string | null,"reason"?: string,"required_level"?: number,"similar_to"?: string | null,"similarity"?: number | null,"skill_id"?: number | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competition_skill_suggestions_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competition_skill_suggestions_new_domain_id_fkey"
      columns: ["new_domain_id"]
isOneToOne: false
      referencedRelation: "skill_domains"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competition_skill_suggestions_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"competitions": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"deadline": string | null,"description": string | null,"eligibility_levels": (Database["public"]['Enums']["education_level"])[],"eligibility_note": string | null,"embedding": string | null,"format": Database["public"]['Enums']["competition_format"],"id": string,"is_published": boolean,"is_sample": boolean,"location": string | null,"location_type": Database["public"]['Enums']["location_type"],"max_year": number | null,"min_year": number | null,"official_url": string,"organizer": string,"poster_url": string | null,"search_tsv": unknown,"source_checked_at": string | null,"starts_on": string | null,"team_size_max": number | null,"team_size_min": number | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"eligibility_levels"?: (Database["public"]['Enums']["education_level"])[],"eligibility_note"?: string | null,"embedding"?: string | null,"format"?: Database["public"]['Enums']["competition_format"],"id"?: string,"is_published"?: boolean,"is_sample"?: boolean,"location"?: string | null,"location_type"?: Database["public"]['Enums']["location_type"],"max_year"?: number | null,"min_year"?: number | null,"official_url": string,"organizer": string,"poster_url"?: string | null,"search_tsv"?: never,"source_checked_at"?: string | null,"starts_on"?: string | null,"team_size_max"?: number | null,"team_size_min"?: number | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"eligibility_levels"?: (Database["public"]['Enums']["education_level"])[],"eligibility_note"?: string | null,"embedding"?: string | null,"format"?: Database["public"]['Enums']["competition_format"],"id"?: string,"is_published"?: boolean,"is_sample"?: boolean,"location"?: string | null,"location_type"?: Database["public"]['Enums']["location_type"],"max_year"?: number | null,"min_year"?: number | null,"official_url"?: string,"organizer"?: string,"poster_url"?: string | null,"search_tsv"?: never,"source_checked_at"?: string | null,"starts_on"?: string | null,"team_size_max"?: number | null,"team_size_min"?: number | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"learning_path_steps": {
                  Row: {
                    "completed_at": string | null,"detail": string | null,"id": string,"path_id": string,"resource_id": number | null,"sort": number,"step_kind": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"detail"?: string | null,"id"?: string,"path_id": string,"resource_id"?: number | null,"sort": number,"step_kind": string,"title": string
                  }
                  Update: {
                    "completed_at"?: string | null,"detail"?: string | null,"id"?: string,"path_id"?: string,"resource_id"?: number | null,"sort"?: number,"step_kind"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_path_steps_path_id_fkey"
      columns: ["path_id"]
isOneToOne: false
      referencedRelation: "learning_paths"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_path_steps_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "learning_resources"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_paths": {
                  Row: {
                    "ai_tips": Json | null,"archived_at": string | null,"based_on_result_id": string | null,"created_at": string,"from_level": number,"id": string,"skill_id": number,"target_level": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_tips"?: Json | null,"archived_at"?: string | null,"based_on_result_id"?: string | null,"created_at"?: string,"from_level": number,"id"?: string,"skill_id": number,"target_level": number,"user_id": string
                  }
                  Update: {
                    "ai_tips"?: Json | null,"archived_at"?: string | null,"based_on_result_id"?: string | null,"created_at"?: string,"from_level"?: number,"id"?: string,"skill_id"?: number,"target_level"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_paths_based_on_result_id_fkey"
      columns: ["based_on_result_id"]
isOneToOne: false
      referencedRelation: "assessment_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_paths_based_on_result_id_fkey"
      columns: ["based_on_result_id"]
isOneToOne: false
      referencedRelation: "latest_skill_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_paths_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_resources": {
                  Row: {
                    "created_at": string,"education_level": Database["public"]['Enums']["education_level"] | null,"embedding": string | null,"id": number,"is_free": boolean,"kind": string,"language": string,"level_from": number,"level_to": number,"provider": string,"skill_id": number,"title": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"education_level"?: Database["public"]['Enums']["education_level"] | null,"embedding"?: string | null,"id"?: number,"is_free"?: boolean,"kind": string,"language"?: string,"level_from": number,"level_to": number,"provider": string,"skill_id": number,"title": string,"url": string
                  }
                  Update: {
                    "created_at"?: string,"education_level"?: Database["public"]['Enums']["education_level"] | null,"embedding"?: string | null,"id"?: number,"is_free"?: boolean,"kind"?: string,"language"?: string,"level_from"?: number,"level_to"?: number,"provider"?: string,"skill_id"?: number,"title"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_resources_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"option_entries": {
                  Row: {
                    "created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"description": string | null,"domain_id": number | null,"id": string,"kind": string,"label_en": string | null,"model": string | null,"reason": string | null,"similar_to": string | null,"similarity": number | null,"skill_id": number | null,"status": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string | null,"domain_id"?: number | null,"id"?: string,"kind": string,"label_en"?: string | null,"model"?: string | null,"reason"?: string | null,"similar_to"?: string | null,"similarity"?: number | null,"skill_id"?: number | null,"status"?: string,"value": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string | null,"domain_id"?: number | null,"id"?: string,"kind"?: string,"label_en"?: string | null,"model"?: string | null,"reason"?: string | null,"similar_to"?: string | null,"similarity"?: number | null,"skill_id"?: number | null,"status"?: string,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "option_entries_domain_id_fkey"
      columns: ["domain_id"]
isOneToOne: false
      referencedRelation: "skill_domains"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "option_entries_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"practical_submissions": {
                  Row: {
                    "assessment_id": number,"created_at": string,"file_path": string | null,"id": string,"link_url": string | null,"reflection": string,"reviewed_at": string | null,"reviewed_level": number | null,"reviewer_id": string | null,"reviewer_notes": string | null,"rubric_version_id": number,"status": Database["public"]['Enums']["submission_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": number,"created_at"?: string,"file_path"?: string | null,"id"?: string,"link_url"?: string | null,"reflection": string,"reviewed_at"?: string | null,"reviewed_level"?: number | null,"reviewer_id"?: string | null,"reviewer_notes"?: string | null,"rubric_version_id": number,"status"?: Database["public"]['Enums']["submission_status"],"user_id": string
                  }
                  Update: {
                    "assessment_id"?: number,"created_at"?: string,"file_path"?: string | null,"id"?: string,"link_url"?: string | null,"reflection"?: string,"reviewed_at"?: string | null,"reviewed_level"?: number | null,"reviewer_id"?: string | null,"reviewer_notes"?: string | null,"rubric_version_id"?: number,"status"?: Database["public"]['Enums']["submission_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practical_submissions_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practical_submissions_rubric_version_id_fkey"
      columns: ["rubric_version_id"]
isOneToOne: false
      referencedRelation: "rubric_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_embeddings": {
                  Row: {
                    "embedding": string,"input_hash": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "embedding": string,"input_hash": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "embedding"?: string,"input_hash"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "academic_year": number | null,"avatar_path": string | null,"bio": string | null,"career_interests": (string)[],"competition_categories": (string)[],"competition_formats": (Database["public"]['Enums']["location_type"])[],"created_at": string,"education_level": Database["public"]['Enums']["education_level"] | null,"experience_level": Database["public"]['Enums']["experience_level"] | null,"faculty": string | null,"full_name": string | null,"id": string,"institution": string | null,"interests": (string)[],"is_discoverable": boolean,"learning_goals": string | null,"locale": string,"onboarding_completed_at": string | null,"onboarding_step": number,"portfolio_file_path": string | null,"portfolio_public": boolean,"portfolio_url": string | null,"public_handle": string | null,"show_skills_public": boolean,"skills_to_develop": (string)[],"team_preference": Database["public"]['Enums']["team_preference"] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year"?: number | null,"avatar_path"?: string | null,"bio"?: string | null,"career_interests"?: (string)[],"competition_categories"?: (string)[],"competition_formats"?: (Database["public"]['Enums']["location_type"])[],"created_at"?: string,"education_level"?: Database["public"]['Enums']["education_level"] | null,"experience_level"?: Database["public"]['Enums']["experience_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id": string,"institution"?: string | null,"interests"?: (string)[],"is_discoverable"?: boolean,"learning_goals"?: string | null,"locale"?: string,"onboarding_completed_at"?: string | null,"onboarding_step"?: number,"portfolio_file_path"?: string | null,"portfolio_public"?: boolean,"portfolio_url"?: string | null,"public_handle"?: string | null,"show_skills_public"?: boolean,"skills_to_develop"?: (string)[],"team_preference"?: Database["public"]['Enums']["team_preference"] | null,"updated_at"?: string
                  }
                  Update: {
                    "academic_year"?: number | null,"avatar_path"?: string | null,"bio"?: string | null,"career_interests"?: (string)[],"competition_categories"?: (string)[],"competition_formats"?: (Database["public"]['Enums']["location_type"])[],"created_at"?: string,"education_level"?: Database["public"]['Enums']["education_level"] | null,"experience_level"?: Database["public"]['Enums']["experience_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id"?: string,"institution"?: string | null,"interests"?: (string)[],"is_discoverable"?: boolean,"learning_goals"?: string | null,"locale"?: string,"onboarding_completed_at"?: string | null,"onboarding_step"?: number,"portfolio_file_path"?: string | null,"portfolio_public"?: boolean,"portfolio_url"?: string | null,"public_handle"?: string | null,"show_skills_public"?: boolean,"skills_to_develop"?: (string)[],"team_preference"?: Database["public"]['Enums']["team_preference"] | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"projects": {
                  Row: {
                    "created_at": string,"description": string | null,"ended_on": string | null,"id": string,"image_path": string | null,"is_public": boolean,"role": string | null,"started_on": string | null,"title": string,"updated_at": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"ended_on"?: string | null,"id"?: string,"image_path"?: string | null,"is_public"?: boolean,"role"?: string | null,"started_on"?: string | null,"title": string,"updated_at"?: string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"ended_on"?: string | null,"id"?: string,"image_path"?: string | null,"is_public"?: boolean,"role"?: string | null,"started_on"?: string | null,"title"?: string,"updated_at"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rubric_versions": {
                  Row: {
                    "created_at": string,"descriptors": NonNullable<Json>,"effective_from": string,"id": number,"is_current": boolean,"scoring": NonNullable<Json>,"skill_id": number,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"descriptors": NonNullable<Json>,"effective_from"?: string,"id"?: number,"is_current"?: boolean,"scoring"?: NonNullable<Json>,"skill_id": number,"version": string
                  }
                  Update: {
                    "created_at"?: string,"descriptors"?: NonNullable<Json>,"effective_from"?: string,"id"?: number,"is_current"?: boolean,"scoring"?: NonNullable<Json>,"skill_id"?: number,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rubric_versions_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"skill_domains": {
                  Row: {
                    "code": string,"icon": string,"id": number,"name_en": string,"name_th": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"icon"?: string,"id": number,"name_en": string,"name_th": string,"sort"?: number
                  }
                  Update: {
                    "code"?: string,"icon"?: string,"id"?: number,"name_en"?: string,"name_th"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"skill_evidence": {
                  Row: {
                    "certificate_id": string | null,"competition_entry_id": string | null,"created_at": string,"description": string | null,"file_path": string | null,"id": string,"is_public": boolean,"kind": Database["public"]['Enums']["evidence_kind"],"project_id": string | null,"skill_id": number,"title": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_id"?: string | null,"competition_entry_id"?: string | null,"created_at"?: string,"description"?: string | null,"file_path"?: string | null,"id"?: string,"is_public"?: boolean,"kind": Database["public"]['Enums']["evidence_kind"],"project_id"?: string | null,"skill_id": number,"title": string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "certificate_id"?: string | null,"competition_entry_id"?: string | null,"created_at"?: string,"description"?: string | null,"file_path"?: string | null,"id"?: string,"is_public"?: boolean,"kind"?: Database["public"]['Enums']["evidence_kind"],"project_id"?: string | null,"skill_id"?: number,"title"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skill_evidence_certificate_id_fkey"
      columns: ["certificate_id"]
isOneToOne: false
      referencedRelation: "certificates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_evidence_competition_entry_id_fkey"
      columns: ["competition_entry_id"]
isOneToOne: false
      referencedRelation: "competition_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_evidence_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_evidence_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"skills": {
                  Row: {
                    "code": string,"description_th": string | null,"domain_id": number,"id": number,"methods": (string)[],"name_en": string,"name_th": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description_th"?: string | null,"domain_id": number,"id": number,"methods"?: (string)[],"name_en": string,"name_th": string,"sort"?: number
                  }
                  Update: {
                    "code"?: string,"description_th"?: string | null,"domain_id"?: number,"id"?: number,"methods"?: (string)[],"name_en"?: string,"name_th"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "skills_domain_id_fkey"
      columns: ["domain_id"]
isOneToOne: false
      referencedRelation: "skill_domains"
      referencedColumns: ["id"]
    }
                  ]
                },"team_applications": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"message": string | null,"position_id": string | null,"status": Database["public"]['Enums']["request_status"],"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"position_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"team_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"position_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_applications_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "team_positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_invitations": {
                  Row: {
                    "created_at": string,"id": string,"invitee_id": string,"inviter_id": string,"message": string | null,"position_id": string | null,"responded_at": string | null,"status": Database["public"]['Enums']["request_status"],"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"invitee_id": string,"inviter_id": string,"message"?: string | null,"position_id"?: string | null,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"team_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"invitee_id"?: string,"inviter_id"?: string,"message"?: string | null,"position_id"?: string | null,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_invitations_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "team_positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_invitations_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "joined_at": string,"position_title": string | null,"role": Database["public"]['Enums']["team_role"],"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "joined_at"?: string,"position_title"?: string | null,"role"?: Database["public"]['Enums']["team_role"],"team_id": string,"user_id": string
                  }
                  Update: {
                    "joined_at"?: string,"position_title"?: string | null,"role"?: Database["public"]['Enums']["team_role"],"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_milestones": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"due_date": string | null,"id": string,"team_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"id"?: string,"team_id": string,"title": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"id"?: string,"team_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_milestones_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_positions": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_open": boolean,"min_level": number | null,"skill_id": number | null,"team_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_open"?: boolean,"min_level"?: number | null,"skill_id"?: number | null,"team_id": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_open"?: boolean,"min_level"?: number | null,"skill_id"?: number | null,"team_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_positions_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_positions_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_posts": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"id"?: string,"team_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_posts_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_tasks": {
                  Row: {
                    "assignee_id": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_date": string | null,"id": string,"milestone_id": string | null,"status": Database["public"]['Enums']["task_status"],"team_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"milestone_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"team_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"milestone_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"team_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_tasks_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "team_milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_tasks_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_workspaces": {
                  Row: {
                    "project_overview": string | null,"team_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "project_overview"?: string | null,"team_id": string,"updated_at"?: string
                  }
                  Update: {
                    "project_overview"?: string | null,"team_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_workspaces_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "capacity": number,"competition_id": string | null,"created_at": string,"description": string | null,"id": string,"is_recruiting": boolean,"name": string,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number,"competition_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_recruiting"?: boolean,"name": string,"owner_id": string,"updated_at"?: string
                  }
                  Update: {
                    "capacity"?: number,"competition_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_recruiting"?: boolean,"name"?: string,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    }
                  ]
                },"user_skills": {
                  Row: {
                    "self_level": number,"skill_id": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "self_level": number,"skill_id": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "self_level"?: number,"skill_id"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"workspace_resources": {
                  Row: {
                    "created_at": string,"file_path": string | null,"file_size": number | null,"id": string,"team_id": string,"title": string,"uploaded_by": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"team_id": string,"title": string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"team_id"?: string,"title"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspace_resources_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "directory_skill_levels": {
                  Row: {
                    "created_at": string,"level": number | null,"skill_id": number,"status": Database["public"]['Enums']["result_status"],"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"latest_skill_results": {
                  Row: {
                    "ai_explanation": Json | null,"application_pct": number | null,"attempt_id": string | null,"created_at": string,"id": string,"knowledge_pct": number | null,"level": number | null,"method": Database["public"]['Enums']["result_method"],"rationale": string,"rubric_version_id": number,"skill_id": number,"status": Database["public"]['Enums']["result_status"],"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "assessment_attempts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_rubric_version_id_fkey"
      columns: ["rubric_version_id"]
isOneToOne: false
      referencedRelation: "rubric_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_cards": {
                  Row: {
                    "academic_year": number | null,"avatar_path": string | null,"competition_categories": (string)[],"education_level": Database["public"]['Enums']["education_level"] | null,"experience_level": Database["public"]['Enums']["experience_level"] | null,"faculty": string | null,"full_name": string | null,"id": string,"institution": string | null,"interests": (string)[],"is_discoverable": boolean,"skills_to_develop": (string)[],"team_preference": Database["public"]['Enums']["team_preference"] | null
                  }
                  ComputedFields: never
                  Insert: {
                           "academic_year"?: number | null,"avatar_path"?: string | null,"competition_categories"?: (string)[] | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"experience_level"?: Database["public"]['Enums']["experience_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id"?: string | null,"institution"?: string | null,"interests"?: (string)[] | null,"is_discoverable"?: boolean | null,"skills_to_develop"?: (string)[] | null,"team_preference"?: Database["public"]['Enums']["team_preference"] | null
                         }
                        Update: {
                           "academic_year"?: number | null,"avatar_path"?: string | null,"competition_categories"?: (string)[] | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"experience_level"?: Database["public"]['Enums']["experience_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id"?: string | null,"institution"?: string | null,"interests"?: (string)[] | null,"is_discoverable"?: boolean | null,"skills_to_develop"?: (string)[] | null,"team_preference"?: Database["public"]['Enums']["team_preference"] | null
                         }
                        Relationships: [
                    
                  ]
                },"public_portfolios": {
                  Row: {
                    "academic_year": number | null,"bio": string | null,"education_level": Database["public"]['Enums']["education_level"] | null,"faculty": string | null,"full_name": string | null,"id": string,"institution": string | null,"portfolio_file_path": string | null,"portfolio_url": string | null,"public_handle": string | null,"show_skills_public": boolean
                  }
                  ComputedFields: never
                  Insert: {
                           "academic_year"?: number | null,"bio"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id"?: string | null,"institution"?: string | null,"portfolio_file_path"?: string | null,"portfolio_url"?: string | null,"public_handle"?: string | null,"show_skills_public"?: boolean | null
                         }
                        Update: {
                           "academic_year"?: number | null,"bio"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"faculty"?: string | null,"full_name"?: string | null,"id"?: string | null,"institution"?: string | null,"portfolio_file_path"?: string | null,"portfolio_url"?: string | null,"public_handle"?: string | null,"show_skills_public"?: boolean | null
                         }
                        Relationships: [
                    
                  ]
                },"public_skill_levels": {
                  Row: {
                    "created_at": string,"level": number | null,"method": Database["public"]['Enums']["result_method"],"skill_id": number,"status": Database["public"]['Enums']["result_status"],"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "can_view_profile":
{ Args: { "p_target": string }; Returns: boolean
                           },
"cancel_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"decide_application":
{ Args: { "p_accept": boolean,"p_application": string }; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_team_member":
{ Args: { "p_team": string }; Returns: boolean
                           },
"is_team_owner":
{ Args: { "p_team": string }; Returns: boolean
                           },
"leave_team":
{ Args: { "p_team": string }; Returns: undefined
                           },
"match_competitions":
{ Args: { "p_count"?: number,"p_embedding": string }; Returns: {
              "id": string,"similarity": number
            }[]
                           },
"match_resources":
{ Args: { "p_count"?: number,"p_embedding": string }; Returns: {
              "id": number,"similarity": number
            }[]
                           },
"normalize_name":
{ Args: { "n": string }; Returns: string
                           },
"notify":
{ Args: { "p_body": string,"p_kind": string,"p_link": string,"p_title": string,"p_user": string }; Returns: undefined
                           },
"portfolio_is_public":
{ Args: { "p_user": string }; Returns: boolean
                           },
"rate_limit_hit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"remove_member":
{ Args: { "p_team": string,"p_user": string }; Returns: undefined
                           },
"respond_invitation":
{ Args: { "p_accept": boolean,"p_invitation": string }; Returns: undefined
                           },
"storage_team_member":
{ Args: { "p_name": string }; Returns: boolean
                           },
"withdraw_application":
{ Args: { "p_application": string }; Returns: undefined
                           }
          }
          Enums: {
            "assessment_kind": "knowledge"|"application"|"practical","competition_format": "individual"|"team"|"either","education_level": "high_school"|"university","evidence_kind": "project"|"certificate"|"competition"|"practical_task"|"other","experience_level": "none"|"some"|"experienced","location_type": "online"|"onsite"|"hybrid","question_kind": "knowledge"|"application","request_status": "pending"|"accepted"|"declined"|"withdrawn","result_method": "test"|"practical_review","result_status": "assessed"|"insufficient_evidence","submission_status": "submitted"|"reviewed"|"returned","task_status": "todo"|"in_progress"|"done","team_preference": "individual"|"team"|"either","team_role": "owner"|"member"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "assessment_kind": ["knowledge", "application", "practical"],"competition_format": ["individual", "team", "either"],"education_level": ["high_school", "university"],"evidence_kind": ["project", "certificate", "competition", "practical_task", "other"],"experience_level": ["none", "some", "experienced"],"location_type": ["online", "onsite", "hybrid"],"question_kind": ["knowledge", "application"],"request_status": ["pending", "accepted", "declined", "withdrawn"],"result_method": ["test", "practical_review"],"result_status": ["assessed", "insufficient_evidence"],"submission_status": ["submitted", "reviewed", "returned"],"task_status": ["todo", "in_progress", "done"],"team_preference": ["individual", "team", "either"],"team_role": ["owner", "member"]
          }
        }
} as const

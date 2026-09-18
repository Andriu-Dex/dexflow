const pool=require('../config/database');
async function listTools(boardId,database=pool){
 const [views,policies,automations]=await Promise.all([
  database.query('SELECT id,name,view_kind,filter_value,configuration,position_order FROM project_views WHERE board_id=$1 ORDER BY position_order,id',[boardId]),
  database.query('SELECT id,policy_type,configuration,enforcement_enabled FROM project_policies WHERE board_id=$1 ORDER BY policy_type',[boardId]),
  database.query('SELECT id,name,trigger_text,condition_text,action_text,status FROM automation_drafts WHERE board_id=$1 ORDER BY id',[boardId])
 ]);return{views:views.rows,policies:policies.rows,automations:automations.rows};
}
async function findView(boardId,viewId,database=pool){const r=await database.query('SELECT * FROM project_views WHERE board_id=$1 AND id=$2',[boardId,viewId]);return r.rows[0]||null;}
async function listViewCards(boardId,view,database=pool){
 const params=[boardId];let filter='';
 if(view.view_kind==='sprint'){params.push(view.filter_value);filter=`AND EXISTS (SELECT 1 FROM card_sprints cs JOIN project_sprints s ON s.id=cs.sprint_id AND s.board_id=cs.board_id WHERE cs.task_id=t.id AND cs.board_id=t.board_id AND s.source_external_id=$2)`;}
 else if(view.view_kind==='deliverable'){params.push(view.filter_value);filter='AND d.classification=$2';}
 else if(view.view_kind==='review'){params.push(view.filter_value);filter='AND d.acceptance_status=$2';}
 else if(view.view_kind==='card_type'){params.push(view.filter_value);filter='AND t.card_type=$2';}
 else if(view.view_kind==='status'){params.push(view.filter_value);filter=`AND EXISTS (SELECT 1 FROM card_labels cl JOIN labels l ON l.id=cl.label_id AND l.board_id=cl.board_id WHERE cl.task_id=t.id AND cl.board_id=t.board_id AND LOWER(l.name)=LOWER($2))`;}
 else if(view.view_kind==='calendar'){filter='AND (t.start_at IS NOT NULL OR t.due_at IS NOT NULL)';}
 const r=await database.query(`SELECT t.id,t.name,t.card_type,t.start_at,t.due_at,t.completed_at,c.name AS list_name,d.acceptance_status FROM tasks t JOIN columns c ON c.id=t.column_id AND c.board_id=t.board_id LEFT JOIN card_deliverables d ON d.task_id=t.id AND d.board_id=t.board_id WHERE t.board_id=$1 AND t.deleted_at IS NULL ${filter} ORDER BY COALESCE(t.due_at,t.start_at) NULLS LAST,t.position_order,t.id LIMIT 200`,params);return r.rows;
}
module.exports={listTools,findView,listViewCards};

output "schedule_names" {
  value = { for k, s in aws_scheduler_schedule.job : k => s.name }
}

output "dlq_name" {
  value = aws_sqs_queue.dlq.name
}

output "dlq_arn" {
  value = aws_sqs_queue.dlq.arn
}

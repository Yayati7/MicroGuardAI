package com.MicroGuardAI.aianalysisservice.repository;

import com.MicroGuardAI.aianalysisservice.models.RemediationFix;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface RemediationFixRepository extends MongoRepository<RemediationFix, String> {
    List<RemediationFix> findByProjectIdAndUserIdOrderByCreatedAtDesc(String projectId, String userId);

    long countByProjectIdAndUserIdAndCreatedAtAfter(String projectId, String userId, LocalDateTime after);
}
